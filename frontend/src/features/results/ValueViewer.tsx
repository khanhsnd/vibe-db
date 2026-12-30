import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Search, WandSparkles } from 'lucide-react'

import { cn } from '@/lib/cn'

import { DocumentView, type DocumentHandle } from './DocumentView'
import { documentMarkup } from './documentPage'
import { GeoShape } from './GeoShape'
import { HtmlView } from './HtmlView'
import { jsonProblem, layJSON } from './jsonLayout'
import { type Notation } from './notation'
import {
  dataURI,
  decodeBinary,
  detect,
  hexDump,
  holdsMarkup,
  parseArray,
  type GeoJSON,
  type ValueKind,
} from './value'

/** How much of a blob is dumped. Beyond this a reader is not reading bytes, they are scrolling. */
const HEX_LIMIT = 4096

/**
 * JSON laid out, in the shape a layout arrives in. It is `jsonLayout`'s — lossless, so a large number
 * is never rounded on its way to the screen — where a document store's own notation is the
 * *engine's* `Format`, and both reach the same view.
 */
const layJSONAsync = (value: string) => Promise.resolve(layJSON(value))

/**
 * One cell's value, shown as the thing it *is*. Which views a value offers is read off the value
 * rather than off its column — see `value.ts` — because every value crosses the wire as text and a
 * `TEXT` column holds JSON as often as a `JSON` one does.
 *
 * **A value is written back in whichever view it is read in**, where the surface can write at all:
 * `Raw`, the laid-out `JSON` and the laid-out `Document` are all typed into, because a document is
 * the thing a reader most often opens the viewer to change and sending them to `Raw` to change it
 * is sending them to the one view that does not lay it out. The rest — a hex dump, a drawing, a
 * list of items — are renderings of bytes and shapes rather than of text, and writing one back
 * would write the rendering; `Raw` is beside them for that.
 */
export function ValueViewer({
  value,
  columnType,
  /** Absent for a read-only surface, exactly as `ResultGrid.onEditCell` is. */
  onChange,
  formatValue,
  className,
}: {
  value: string | null
  columnType?: string | undefined
  onChange?: ((next: string) => void) | undefined
  /**
   * Lays a value out in the engine's own notation — the driver's `Format`, since **how text is laid
   * out is lexical and therefore the engine's** and a document store's documents are not JSON. A
   * surface that cannot reach a session leaves it out, and a document then offers `Raw` alone.
   *
   * It must be **referentially stable**: the document view calls it from an effect, and one rebuilt
   * every render would never settle.
   */
  formatValue?: ((value: string) => Promise<string>) | undefined
  className?: string | undefined
}) {
  const { arrived, reread, write } = useArrived(value, onChange)

  const found = useMemo(() => detect(arrived, columnType), [arrived, columnType])
  // Whether a document has a page in it, which is the one thing the views need that the *kind* of a
  // value does not say — a document is a document whether some field of it holds markup or not.
  const markup = useMemo(() => arrived !== null && holdsMarkup(arrived), [arrived])
  // The *presence* of a formatter decides the views, never its identity: an unstable one would
  // otherwise rebuild the list every render and knock the reader back to the first tab.
  const laidOut = formatValue !== undefined
  const editable = onChange !== undefined
  const views = useMemo(
    () => viewsFor(found.kind, laidOut, editable, markup),
    [found.kind, laidOut, editable, markup],
  )

  const [view, setView] = useState(views[0] ?? 'raw')
  // A different cell is a different value, and the view it was last read in may not exist here.
  useEffect(() => {
    setView(views[0] ?? 'raw')
  }, [views])

  /**
   * Opening another view reads the value again as it now stands, so an edit typed into `Raw` is
   * what the Document view lays out — and a value edited into something else is read as that.
   */
  const show = (one: ViewKind) => {
    setView(one)
    reread()
    setRefused(null)
  }

  /**
   * **Format** lays the value out again as it now stands — the layout a reader's own typing has
   * pulled apart. JSON that does not parse is not laid out at all: it is said why, under the view,
   * and the text is left exactly as typed. Formatting stages nothing, for the reason opening a cell
   * stages nothing: the layout differs from the value by its whitespace alone.
   */
  const [laps, setLaps] = useState(0)
  const [refused, setRefused] = useState<string | null>(null)
  const formats = editable && (view === 'json' || view === 'document') && value !== null
  const format = () => {
    if (value === null) return
    const problem = view === 'json' ? jsonProblem(value) : null
    setRefused(problem)
    if (problem !== null) return
    reread()
    setLaps((lap) => lap + 1)
  }

  // Said as it is typed, so a document broken three edits ago is not found out at Apply.
  const typedProblem =
    view === 'json' && editable && value !== null && value !== arrived ? jsonProblem(value) : null
  const problem = refused ?? typedProblem

  /**
   * **Find** searches the text in front, so it is offered on the views that are text and on no
   * drawing of one. The document binds `Ctrl`+`F` itself; what is caught here is the same key pressed
   * with the focus still on this strip, which is where picking a tab leaves it.
   */
  const text = useRef<DocumentHandle>(null)
  const searches = value !== null && SEARCHABLE.has(view)
  const onFindKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !searches) return
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
    if (event.key.toLowerCase() !== 'f') return
    event.preventDefault()
    text.current?.find()
  }

  return (
    <div onKeyDown={onFindKey} className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex h-7 shrink-0 items-center gap-1 border-b border-line bg-bar px-1.5">
        {views.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === view}
            onClick={() => show(one)}
            className={cn(
              'h-5 rounded px-1.5 text-2xs font-medium transition-colors',
              one === view ? 'bg-accent-subtle text-accent' : 'text-muted hover:bg-hover',
            )}
          >
            {VIEW_LABEL[one]}
          </button>
        ))}

        <div className="min-w-2 flex-1" />
        {searches ? (
          <button
            type="button"
            title="Find in this value (Ctrl+F)"
            onClick={() => text.current?.find()}
            className="flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-2xs font-medium text-muted hover:bg-hover hover:text-fg"
          >
            <Search size={11} />
            Find
          </button>
        ) : null}
        {formats ? (
          <button
            type="button"
            title="Lay the value out again"
            onClick={format}
            className="flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-2xs font-medium text-muted hover:bg-hover hover:text-fg"
          >
            <WandSparkles size={11} />
            Format
          </button>
        ) : null}
        <span className="shrink-0 font-mono text-2xs text-faint">{found.label}</span>
      </div>

      <View
        view={view}
        kind={found.kind}
        value={value}
        opened={arrived}
        laps={laps}
        textRef={text}
        onChange={
          write &&
          ((next: string) => {
            setRefused(null)
            write(next)
          })
        }
        formatValue={formatValue}
      />

      {problem !== null ? (
        <p className="shrink-0 border-t border-line px-3 py-1 text-xs text-danger">
          Not valid JSON: {problem}
        </p>
      ) : null}
    </div>
  )
}

/**
 * The value as it last **arrived** — the cell the viewer opened on, a Discard, a NULL ticked —
 * rather than as it is being typed. What a reader types comes straight back here as the same prop,
 * and reading a keystroke as a new value would take a half-typed document for plain text and pull
 * its own tab out from under the reader, and lay the line out again around the caret.
 *
 * `write` is what a view changes the value through, and `reread` is how opening another view takes
 * what is there now.
 */
function useArrived(value: string | null, onChange?: (next: string) => void) {
  const typed = useRef<string | null>(null)
  const [arrived, setArrived] = useState(value)

  if (value !== arrived && value !== typed.current) setArrived(value)

  return {
    arrived,
    reread: () => setArrived(value),
    write:
      onChange &&
      ((next: string) => {
        typed.current = next
        onChange(next)
      }),
  }
}

type ViewKind = 'raw' | 'json' | 'document' | 'map' | 'list' | 'hex' | 'image' | 'html'

const VIEW_LABEL: Record<ViewKind, string> = {
  raw: 'Raw',
  json: 'JSON',
  document: 'Document',
  map: 'Shape',
  list: 'Items',
  hex: 'Hex',
  image: 'Image',
  html: 'Page',
}

/** The views that are the value's own text, and so the ones a Find has something to search. */
const SEARCHABLE: ReadonlySet<ViewKind> = new Set(['raw', 'json', 'document'])

/**
 * Which views a value offers, most useful first — that first one is what opens. The order is the
 * point: a reader who opened a GeoJSON cell wants to see the shape, and one who opened a blob
 * wants to know whether it is a picture before they want its bytes.
 *
 * A **document** is the one view a value can be denied: laying it out is the driver's, so a surface
 * with no session to ask has nothing to lay it out with and offers what cannot be wrong instead.
 * `Page` is never denied for that reason — the structure it draws is the library's grammar and asks
 * nothing of a session — and where a document holds markup it sits **between the document and its
 * text**, which is where a reader looking for that markup looks: past the reading of the document,
 * before the raw of it.
 */
function viewsFor(
  kind: ValueKind,
  laidOut: boolean,
  editable: boolean,
  markup: boolean,
): ViewKind[] {
  switch (kind) {
    case 'geojson':
      return ['map', 'json', 'raw']
    case 'json':
      return markup ? ['json', 'html', 'raw'] : ['json', 'raw']
    case 'document': {
      const laid: ViewKind[] = laidOut ? ['document'] : []
      return markup ? [...laid, 'html', 'raw'] : [...laid, 'raw']
    }
    case 'array':
      // `Items` is a reading view. An editable cell editor must open on its text input, not make
      // the reader select Raw before they can change a PostgreSQL array literal.
      return editable ? ['raw', 'list'] : ['list', 'raw']
    case 'html':
      // A drawn page is a reading view for the same reason `Items` is: it is a rendering of the
      // markup and not the markup, so a cell that can be written opens on the text that writes it.
      return editable ? ['raw', 'html'] : ['html', 'raw']
    case 'binary':
      return ['image', 'hex', 'raw']
    default:
      return ['raw']
  }
}

function View({
  view,
  kind,
  value,
  opened,
  laps,
  textRef,
  onChange,
  formatValue,
}: {
  /** The document in front, on a view that is one — what Find is asked of. */
  textRef: Ref<DocumentHandle>
  /** How many times Format was pressed — each press lays the value out again. */
  laps: number
  /** What the cell holds now, which is what `Raw` shows and what typing into it changes. */
  value: string | null
  /** That same value as this view opened on it — every laid-out view reads this one. */
  opened: string | null
  view: ViewKind
  /** What the value is, which is what tells `Page` whether it draws markup or a whole document. */
  kind: ValueKind
  onChange?: ((next: string) => void) | undefined
  formatValue?: ((value: string) => Promise<string>) | undefined
}) {
  if (value === null || opened === null) {
    return <Note>This cell holds NULL.</Note>
  }

  switch (view) {
    case 'json':
      return (
        <Laid
          text={opened}
          laps={laps}
          notation="json"
          lay={layJSONAsync}
          textRef={textRef}
          onChange={onChange}
        />
      )

    case 'document':
      return (
        <Laid
          text={opened}
          laps={laps}
          notation="shell"
          lay={formatValue}
          textRef={textRef}
          onChange={onChange}
        />
      )

    case 'map':
      return <GeoShape shape={JSON.parse(opened) as GeoJSON} />

    case 'list':
      return <Items items={parseArray(opened) ?? []} />

    case 'hex':
      return <Binary value={opened} />

    case 'image':
      return <Picture value={opened} />

    case 'html':
      return <Page text={opened} notation={NOTATIONS[kind]} />

    default:
      return (
        // The same view as the laid-out ones rather than a `<textarea>`, because a match can only be
        // marked in text whose lines this app draws.
        <DocumentView ref={textRef} text={value} wrap onChange={onChange} />
      )
  }
}

/**
 * Which notation a document is written in, where the value is one at all. A cell that is markup and
 * nothing else has none: its text *is* the page, and there is no structure to draw around it.
 */
const NOTATIONS: Partial<Record<ValueKind, Notation>> = {
  json: 'json',
  document: 'shell',
}

/**
 * The value drawn as a page. Markup is drawn as the page it is; a **document** is drawn as the page
 * its fields make — see `documentPage`, which is where a field holding markup is drawn as that
 * markup and a field holding nothing drawable is drawn as an empty square.
 *
 * The markup is built once per value, because building it parses the document.
 */
function Page({ text, notation }: { text: string; notation?: Notation | undefined }) {
  const markup = useMemo(
    () => (notation === undefined ? text : documentMarkup(text, notation)),
    [text, notation],
  )
  return <HtmlView markup={markup} />
}

/**
 * A value laid out for reading and typed back in the notation it was laid out in. JSON is laid out
 * by the platform; a document store's own notation — bare keys, `ObjectId(…)`, `ISODate(…)` — by
 * `driver.Text.Format`, over the same tokens its editor and its `Review` read. There is no second
 * formatter on this side: a bare key and where a line breaks are that engine's grammar.
 *
 * It goes up **unformatted first** and is replaced when the layout arrives, so the pane is never
 * blank and a format that cannot run leaves the value readable rather than gone. What is typed into
 * it goes back as the notation it was shown in, which is the notation that engine's parser reads.
 */
function Laid({
  text,
  laps,
  notation,
  lay,
  textRef,
  onChange,
}: {
  text: string
  /** Bumped by Format, so a press lays the text out again even where it has not changed. */
  laps: number
  notation: Notation
  lay?: ((value: string) => Promise<string>) | undefined
  textRef: Ref<DocumentHandle>
  onChange?: ((next: string) => void) | undefined
}) {
  const [laid, setLaid] = useState(text)

  useEffect(() => {
    setLaid(text)
    if (!lay) return

    let live = true
    void lay(text).then(
      (next) => {
        if (live) setLaid(next)
      },
      // A layout is a convenience, not the value: the text above already says what the cell holds.
      () => {},
    )
    return () => {
      live = false
    }
  }, [text, lay, laps])

  return <DocumentView ref={textRef} text={laid} notation={notation} onChange={onChange} />
}

function Monospace({ text }: { text: string }) {
  return (
    <pre className="data-font scroll-thin selectable min-h-0 flex-1 overflow-auto px-3 py-2 text-fg">
      {text}
    </pre>
  )
}

function Items({ items }: { items: string[] }) {
  if (items.length === 0) return <Note>This array is empty.</Note>

  return (
    <ol className="scroll-thin min-h-0 flex-1 overflow-auto py-1">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2 px-3 py-0.5">
          <span className="w-8 shrink-0 text-right font-mono text-2xs text-faint">{index}</span>
          {/* An unquoted NULL inside a PostgreSQL array is the absence of a value, and is drawn
              in the same colour the grid draws one. */}
          <span
            className={cn('data-font selectable min-w-0 break-all', item === 'NULL' && 'text-null')}
          >
            {item}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Binary({ value }: { value: string }) {
  const bytes = useMemo(() => decodeBinary(value), [value])
  const lines = useMemo(() => hexDump(bytes, HEX_LIMIT), [bytes])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Monospace text={lines.join('\n')} />
      {bytes.length > HEX_LIMIT ? (
        <p className="shrink-0 border-t border-line px-3 py-1 text-2xs text-faint">
          The first {HEX_LIMIT.toLocaleString()} bytes of {bytes.length.toLocaleString()}.
        </p>
      ) : null}
    </div>
  )
}

/**
 * The picture a blob holds, where its first bytes say it is one. The bytes are already here, so
 * the data URI reaches nothing: nothing in a reader's database is ever sent anywhere to be drawn.
 */
function Picture({ value }: { value: string }) {
  const source = useMemo(() => dataURI(decodeBinary(value)), [value])

  if (source === null) {
    return <Note>These bytes do not begin like an image. The Hex view is beside this one.</Note>
  }

  return (
    <div className="scroll-thin grid min-h-0 flex-1 place-items-center overflow-auto p-3">
      <img src={source} alt="The image this cell holds" className="max-h-full max-w-full" />
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="min-h-0 flex-1 px-3 py-2 text-xs text-muted">{children}</p>
}
