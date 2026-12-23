import { StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, keymap, ViewPlugin, type DecorationSet } from '@codemirror/view'

import type { ScriptName, ScriptReview } from '@/bridge/query'

import { position } from './diagnostics'

/** Where a name leads: to the place in the script that declares it, or to a table. */
export type LinkTarget = { offset: number } | { table: ScriptName }

/** A name of the script that leads somewhere, in the byte offsets a review reports. */
export interface NameLink {
  start: number
  end: number
  to: LinkTarget
}

/**
 * What each name of a script leads to, out of the driver's own reading of it.
 *
 * An alias leads to where it is declared, and a table or a column to the table. The qualifier of
 * `orders.total` is declared by the `FROM` that names the table, so it leads where that name does.
 * `columns` is the bare ones, which only the catalogue can say the table of.
 */
export function linksOf(
  review: ScriptReview,
  columns: readonly ScriptName[],
  opens: (name: ScriptName) => boolean,
): NameLink[] {
  const tables = new Map(
    review.names.filter((one) => one.column === '').map((one) => [one.start, one]),
  )

  return [
    ...[...review.names, ...columns].map((one) => ({ start: one.start, end: one.end, to: { table: one } })),
    ...review.locals.flatMap((local) => {
      const table = tables.get(local.start)
      const to: LinkTarget = table === undefined ? { offset: local.start } : { table }
      return local.uses.map((use) => ({ start: use.start, end: use.end, to }))
    }),
  ].filter(({ to }) => 'offset' in to || opens(to.table))
}

interface Placed {
  from: number
  to: number
  link: NameLink
}

const setLinks = StateEffect.define<Placed[]>()
const hover = StateEffect.define<Placed | null>()

const linkMark = Decoration.mark({ class: 'cm-name-link' })

/**
 * The links of the text as it was last read, and none at all once it has moved on: a mark a letter
 * out is untidy, but a press that opened the wrong table is wrong.
 */
const linksField = StateField.define<{ all: Placed[]; hovered: DecorationSet }>({
  create: () => ({ all: [], hovered: Decoration.none }),
  update(held, transaction) {
    let next = transaction.docChanged ? { all: [], hovered: Decoration.none } : held
    for (const effect of transaction.effects) {
      if (effect.is(setLinks)) next = { all: effect.value, hovered: Decoration.none }
      if (effect.is(hover)) {
        const at = effect.value
        next = {
          all: next.all,
          hovered: at === null ? Decoration.none : Decoration.set(linkMark.range(at.from, at.to)),
        }
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field, (held) => held.hovered),
})

export function showLinks(view: EditorView, links: readonly NameLink[]) {
  const at = position(view.state.doc.toString())
  view.dispatch({
    effects: setLinks.of(
      links.map((link) => ({ from: at(link.start), to: at(link.end), link })),
    ),
  })
}

const linkAt = (view: EditorView, pos: number | null): Placed | null =>
  pos === null
    ? null
    : (view.state.field(linksField).all.find((one) => one.from <= pos && pos <= one.to) ?? null)

/**
 * Following a name: `Ctrl`+click on one, or `F12` with the caret in it. Holding `Ctrl` over a name
 * underlines it first, which is what says that a click would go anywhere.
 */
export function nameLinks(follow: (link: NameLink) => void): Extension {
  const underline = ViewPlugin.fromClass(
    class {
      /** Where the pointer last was, because `Ctrl` may be pressed after it has stopped moving. */
      pointer: { x: number; y: number } | null = null
      shown: Placed | null = null

      constructor(readonly view: EditorView) {}

      show(held: boolean) {
        const found =
          held && this.pointer !== null
            ? linkAt(this.view, this.view.posAtCoords(this.pointer))
            : null
        if (found === this.shown) return
        this.shown = found
        this.view.dispatch({ effects: hover.of(found) })
      }
    },
    {
      eventObservers: {
        mousemove(event) {
          this.pointer = { x: event.clientX, y: event.clientY }
          this.show(event.ctrlKey || event.metaKey)
        },
        mouseleave() {
          this.pointer = null
          this.show(false)
        },
        keydown(event) {
          this.show(event.ctrlKey || event.metaKey)
        },
        keyup(event) {
          this.show(event.ctrlKey || event.metaKey)
        },
      },
    },
  )

  return [
    linksField,
    underline,
    linkTheme,
    EditorView.domEventHandlers({
      mousedown(event, view) {
        if (event.button !== 0 || !(event.ctrlKey || event.metaKey)) return false
        const found = linkAt(view, view.posAtCoords({ x: event.clientX, y: event.clientY }))
        if (found === null) return false
        event.preventDefault()
        follow(found.link)
        return true
      },
    }),
    keymap.of([
      {
        key: 'F12',
        run: (view) => {
          const found = linkAt(view, view.state.selection.main.head)
          if (found !== null) follow(found.link)
          return found !== null
        },
      },
    ]),
  ]
}

const linkTheme = EditorView.baseTheme({
  '.cm-name-link': {
    color: 'var(--accent)',
    textDecoration: 'underline',
    textUnderlineOffset: '3px',
    cursor: 'pointer',
  },
  // The colouring of the word is a span inside the mark, and would otherwise win over it.
  '.cm-name-link *': { color: 'inherit' },
})
