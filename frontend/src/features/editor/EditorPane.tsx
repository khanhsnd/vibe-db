import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  snippet,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, isolateHistory } from '@codemirror/commands'
import { bracketMatching, indentOnInput } from '@codemirror/language'
import { search, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'

import type { Snippet } from '@/bridge/snippets'
import type { ScriptEdit } from '@/bridge/query'
import { useSettingsStore } from '@/stores/settings'

import { diagnostics, position, showDiagnostics, type Diagnostics } from './diagnostics'
import { editorTheme } from './editorTheme'
import { nameLinks, showLinks, type NameLink } from './links'
import { queryLanguage } from './queryLanguage'
import type { QuerySchema } from './sqlLanguage'

// QueryWorkspace runs the query and lays it out from window listeners, so the editor only has to
// keep defaultKeymap from inserting a blank line on the same chord.
const swallowRunShortcut = { key: 'Mod-Enter', run: () => true }

const baseExtensions: Extension = [
  lineNumbers(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  history(),
  drawSelection(),
  indentOnInput(),
  bracketMatching(),
  closeBrackets(),
  autocompletion(),
  // Ctrl+F, over the buffer and never over a server. It is bound in the editor rather than on the
  // window like F5, because what it searches is the text the caret is in.
  search({ top: true }),
  diagnostics,
  keymap.of([
    swallowRunShortcut,
    ...closeBracketsKeymap,
    ...searchKeymap,
    ...defaultKeymap,
    ...historyKeymap,
  ]),
  editorTheme,
]

// The schema sits in a compartment so a late-arriving schema reconfigures completion
// instead of rebuilding the editor and losing the caret and the undo history. Word wrap is one
// for the same reason: the reader turns it off in Settings while an editor is open.
const language = new Compartment()
const wrapping = new Compartment()

const lineWrap = (wordWrap: boolean): Extension => (wordWrap ? EditorView.lineWrapping : [])

/** What the panes around the editor can ask of it: show me that offset, and put this in. */
export interface EditorHandle {
  /** Puts the caret at a **byte** offset — what a review reports — and scrolls it into view. */
  reveal: (offset: number) => void
  /**
   * Puts a snippet's body in at the caret, replacing whatever was selected, and leaves the caret on
   * its first `${…}` field. It is what the library's double-click does, and it goes through the same
   * `snippet` the completion list applies, so a body typed by name and one picked out of the pane
   * behave identically — fields and all.
   */
  insert: (body: string) => void
  /** Puts edits in as one step of the undo, and only where the buffer still holds the text they are of. */
  apply: (sql: string, edits: readonly ScriptEdit[]) => void
}

const NO_LINKS: readonly NameLink[] = []

interface EditorPaneProps {
  value: string
  onChange: (value: string) => void
  onSelectionChange: (selected: string) => void
  schema: QuerySchema
  engine: string
  /** The snippets this editor offers by name, already narrowed to the ones for its engine. */
  library: readonly Snippet[]
  /** What the last review found, marked in the text itself — see `diagnostics.ts`. */
  review: Diagnostics
  /**
   * The text `review` was read from, where the caller has it: marks are drawn over no other. A
   * definition is never reviewed, so its editor leaves this and the three below it out.
   */
  reviewed?: string
  /** The names that lead somewhere — see `links.ts`. */
  links?: readonly NameLink[]
  /** A name was followed: `Ctrl`+click, or `F12`. */
  onFollow?: (link: NameLink) => void
  /** `F2`, with the caret at this **byte** offset. */
  onRename?: (offset: number) => void
  ref?: Ref<EditorHandle>
}

export function EditorPane({
  value,
  onChange,
  onSelectionChange,
  schema,
  engine,
  library,
  review,
  reviewed,
  links = NO_LINKS,
  onFollow,
  onRename,
  ref,
}: EditorPaneProps) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const wordWrap = useSettingsStore((s) => s.settings.wordWrap)

  useImperativeHandle(ref, () => ({
    reveal(offset) {
      const instance = view.current
      if (!instance) return

      const text = instance.state.doc.toString()
      const at = Math.min(position(text)(offset), instance.state.doc.length)
      instance.dispatch({ selection: { anchor: at }, scrollIntoView: true })
      instance.focus()
    },

    insert(body) {
      const instance = view.current
      if (!instance) return

      const { from, to } = instance.state.selection.main
      snippet(body)(instance, null, from, to)
      instance.focus()
    },

    apply(sql, edits) {
      const instance = view.current
      if (!instance || instance.state.doc.toString() !== sql) return

      const at = position(sql)
      instance.dispatch({
        changes: edits.map((one) => ({ from: at(one.start), to: at(one.end), insert: one.text })),
        annotations: isolateHistory.of('full'),
      })
      instance.focus()
    },
  }))

  const emit = useRef({ onChange, onSelectionChange, onFollow, onRename })
  emit.current = { onChange, onSelectionChange, onFollow, onRename }

  const seed = useRef({ value, schema, engine, library, wordWrap })

  useEffect(() => {
    const parent = host.current
    if (!parent) return

    const instance = new EditorView({
      parent,
      state: EditorState.create({
        doc: seed.current.value,
        extensions: [
          baseExtensions,
          nameLinks((link) => emit.current.onFollow?.(link)),
          keymap.of([
            {
              key: 'F2',
              run: ({ state }) => {
                if (emit.current.onRename === undefined) return false
                const before = state.sliceDoc(0, state.selection.main.head)
                emit.current.onRename(new TextEncoder().encode(before).length)
                return true
              },
            },
          ]),
          language.of(
            queryLanguage(seed.current.schema, seed.current.engine, seed.current.library),
          ),
          wrapping.of(lineWrap(seed.current.wordWrap)),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) emit.current.onChange(update.state.doc.toString())
            if (update.docChanged || update.selectionSet) {
              const { from, to } = update.state.selection.main
              emit.current.onSelectionChange(update.state.sliceDoc(from, to))
            }
          }),
        ],
      }),
    })

    view.current = instance
    return () => {
      instance.destroy()
      view.current = null
    }
  }, [])

  // A snippet saved in the pane below reaches this editor's completion the moment it is written,
  // which is the whole reason the library is one store rather than a read per pane.
  useEffect(() => {
    view.current?.dispatch({
      effects: language.reconfigure(queryLanguage(schema, engine, library)),
    })
  }, [schema, engine, library])

  useEffect(() => {
    view.current?.dispatch({ effects: wrapping.reconfigure(lineWrap(wordWrap)) })
  }, [wordWrap])

  useEffect(() => {
    const text = view.current?.state.doc.toString()
    if (reviewed === undefined || text === reviewed) showDiagnostics(view.current, review)
  }, [review, reviewed])

  useEffect(() => {
    const instance = view.current
    if (instance !== null && instance.state.doc.toString() === reviewed) showLinks(instance, links)
  }, [links, reviewed])

  // The store owns the buffer, but echoing our own edits back would reset the caret,
  // so only a genuine divergence is written into the document.
  useEffect(() => {
    const instance = view.current
    if (!instance || instance.state.doc.toString() === value) return
    instance.dispatch({ changes: { from: 0, to: instance.state.doc.length, insert: value } })
  }, [value])

  return <div ref={host} className="data-font scroll-thin h-full min-h-0" />
}
