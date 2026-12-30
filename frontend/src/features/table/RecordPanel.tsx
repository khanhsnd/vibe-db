import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Calendar, Clock3, WandSparkles, X } from 'lucide-react'

import type { Cell } from '@/bridge/tables'
import { APPLY_HINT, onApplyKey } from '@/features/results/applyShortcut'
import { fromPicker, nowText, toPicker } from '@/features/results/CellPicker'
import {
  ColumnTypeIcon,
  temporalPicker,
  typeKind,
  type TemporalPicker,
} from '@/features/results/columnType'
import { DocumentView } from '@/features/results/DocumentView'
import { layJSON } from '@/features/results/jsonLayout'
import type { ResultColumn } from '@/features/results/resultSet'
import { useWholeCells } from '@/features/results/useWholeCells'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { Empty } from '@/shared/ui/Empty'
import { ErrorStrip } from '@/shared/ui/ErrorStrip'
import { Loading } from '@/shared/ui/Loading'

import { changes, readRecord, spellRecord } from './recordJson'

/** What the panel opens at beside the grid, and how far it may be dragged — see `TableDataView`. */
export const RECORD_WIDTH = 380
export const RECORD_HEIGHT = 260

/** Past this, or with a line break in it, a value is typed into a box that wraps rather than a line. */
const LONG_VALUE = 60

type RecordView = 'form' | 'json'

const VIEWS: ReadonlyArray<{ view: RecordView; label: string }> = [
  { view: 'form', label: 'Form' },
  { view: 'json', label: 'JSON' },
]

interface RecordPanelProps {
  /** The columns the grid draws, in its order — each carrying the reference it points along. */
  columns: readonly ResultColumn[]
  /**
   * The focused row's cells **as they now stand**, staged edits laid over, in that same order — or
   * `null` when nothing is focused.
   */
  row: readonly Cell[] | null
  /** What the server holds for each of those cells; `undefined` for a row that is only a draft. */
  original: (column: number) => Cell | undefined
  /** Which record of the whole table that is, counted from one. */
  record: number
  /** Why nothing can be typed, or `undefined` where the row can be written back. */
  readOnly?: string | undefined
  busy: boolean
  /** Whether anything on the grid is staged, which is what Apply has to write. */
  pending: boolean
  isDirty: (column: number) => boolean
  /** Stages a value exactly as an edit in the grid's own cell does. */
  onChange: (column: number, value: Cell) => void
  /** Writes everything staged — the unsaved-changes bar's Apply, from where the reader is typing. */
  onApply: () => void
  /** The control that moves the panel to another side of the grid. */
  dock?: ReactNode
  /** Shuts the panel — the toolbar's `Record` toggle turned off. */
  onClose?: (() => void) | undefined
}

/**
 * **One row read down the page** — the Cell Editor's arrangement applied to a whole row. Every field
 * of the focused row is shown either as a **form**, one box per column, or as one **JSON** object
 * keyed by column name; both are typed into.
 *
 * It is a form and not a second grid (rule 7): one row, nothing to sort, select or page. Like the
 * Cell Editor it holds **no draft of its own** — what is typed is staged on the row's cells as it is
 * typed, so the grid marks them pending at once, **Apply** writes everything staged (the footer's
 * ✓) and **Discard** puts this row's cells back to what the server holds. The one exception is JSON
 * text that does not parse yet: it stays in the box, says why, and stages nothing until it does.
 */
export function RecordPanel(props: RecordPanelProps) {
  // The grid holds only the front of a long value, and this panel writes back what it shows.
  const { cells, error } = useWholeCells(props.row ?? NO_CELLS)

  if (error !== null) return <ErrorStrip error={error} />
  if (cells === null) return <Loading />
  return <RecordPanelBody {...props} row={props.row === null ? null : cells} />
}

const NO_CELLS: readonly Cell[] = []

function RecordPanelBody({
  columns,
  row,
  original,
  record,
  readOnly,
  busy,
  pending,
  isDirty,
  onChange,
  onApply,
  dock,
  onClose,
}: RecordPanelProps) {
  const [view, setView] = useState<RecordView>('form')
  // Each press of Format, counted — the JSON view lays its text out again when the count moves.
  const [laps, setLaps] = useState(0)

  const editable = readOnly === undefined && !busy
  const dirty = row !== null && columns.some((_, at) => isDirty(at))
  // A draft row has nothing on the server to go back to — the footer's Discard drops it whole.
  const restorable = row !== null && columns.some((_, at) => original(at) !== undefined)

  const discard =
    dirty && restorable && editable
      ? () =>
          columns.forEach((_, at) => {
            const was = original(at)
            if (was !== undefined && isDirty(at)) onChange(at, was)
          })
      : undefined

  /** Absent for exactly the reasons Apply is disabled, so the button and Ctrl+S cannot disagree. */
  const apply = pending && editable ? onApply : undefined

  return (
    <div
      onKeyDown={(event) => onApplyKey(event, apply)}
      className="flex h-full min-h-0 flex-col bg-canvas"
    >
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-panel px-2">
        <span className="shrink-0 text-xs font-medium text-fg">Record</span>
        {row !== null ? (
          <span className="shrink-0 font-mono text-2xs text-faint tabular-nums">#{record}</span>
        ) : null}

        <div className="min-w-2 flex-1" />

        <Button onClick={discard} disabled={discard === undefined}>
          Discard
        </Button>
        <Button variant="primary" title={APPLY_HINT} onClick={apply} disabled={apply === undefined}>
          Apply
        </Button>

        {dock ? <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-line" /> : null}
        {dock}

        {onClose ? (
          <button
            type="button"
            aria-label="Close Record"
            title="Close"
            onClick={onClose}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-hover hover:text-fg"
          >
            <X size={13} />
          </button>
        ) : null}
      </div>

      {row === null ? (
        <div className="min-h-0 flex-1">
          <Empty title="No row selected" hint="Click a row in the grid to read it as a record." />
        </div>
      ) : (
        <>
          <div className="flex h-7 shrink-0 items-center gap-1 border-b border-line bg-bar px-1.5">
            {VIEWS.map((one) => (
              <button
                key={one.view}
                type="button"
                aria-pressed={one.view === view}
                onClick={() => setView(one.view)}
                className={cn(
                  'h-5 rounded px-1.5 text-2xs font-medium transition-colors',
                  one.view === view ? 'bg-accent-subtle text-accent' : 'text-muted hover:bg-hover',
                )}
              >
                {one.label}
              </button>
            ))}

            <div className="min-w-2 flex-1" />
            {view === 'json' && editable ? (
              <button
                type="button"
                title="Lay the JSON out again"
                onClick={() => setLaps((lap) => lap + 1)}
                className="flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-2xs font-medium text-muted hover:bg-hover hover:text-fg"
              >
                <WandSparkles size={11} />
                Format
              </button>
            ) : null}
          </div>

          {view === 'form' ? (
            <RecordForm
              columns={columns}
              row={row}
              editable={editable}
              isDirty={isDirty}
              onChange={onChange}
            />
          ) : (
            <RecordJson
              columns={columns}
              row={row}
              editable={editable}
              laps={laps}
              onChange={onChange}
            />
          )}
        </>
      )}

      {readOnly === undefined ? null : (
        <p className="shrink-0 border-t border-line px-3 py-1 text-xs text-warn">{readOnly}</p>
      )}
    </div>
  )
}

function RecordForm({
  columns,
  row,
  editable,
  isDirty,
  onChange,
}: {
  columns: readonly ResultColumn[]
  row: readonly Cell[]
  editable: boolean
  isDirty: (column: number) => boolean
  onChange: (column: number, value: Cell) => void
}) {
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <div className="flex flex-col gap-3">
        {columns.map((column, at) => (
          <Field
            key={column.name}
            column={column}
            value={row[at] ?? null}
            row={row}
            dirty={isDirty(at)}
            readOnly={!editable || column.readOnly === true}
            onChange={(value) => onChange(at, value)}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * One column of the row: a line naming it — type glyph, name, type, `PK`, `changed`, `NULL` — over
 * a box holding its value. A **boolean** is a tick in that box, and a **date or a time** keeps its
 * text and offers the platform's own calendar and **Now** at the box's end, so what was picked is
 * still text the reader can go on typing into.
 */
function Field({
  column,
  value,
  row,
  dirty,
  readOnly,
  onChange,
}: {
  column: ResultColumn
  value: Cell
  row: readonly Cell[]
  dirty: boolean
  readOnly: boolean
  onChange: (value: Cell) => void
}) {
  // The text a NULL ticked off again comes back to, so ticking it on and off loses nothing typed.
  const [text, setText] = useState(value ?? '')
  if (value !== null && value !== text) setText(value)

  const isNull = value === null
  const id = `record-${column.name}`
  const kind = typeKind(column.type)
  const picker = temporalPicker(column.type)
  const long = kind !== 'bool' && (text.length > LONG_VALUE || text.includes('\n'))

  const type = (next: string) => {
    setText(next)
    onChange(next)
  }

  const frame = cn(
    'w-full rounded-md border bg-canvas data-font text-fg',
    'focus-within:border-accent focus-within:ring-1 focus-within:ring-accent',
    dirty ? 'border-warn' : 'border-line-strong',
    readOnly && 'bg-panel',
  )
  const box = cn(
    'min-w-0 flex-1 bg-transparent px-2 py-1 outline-none',
    'placeholder:text-muted placeholder:italic',
    readOnly && 'cursor-default',
  )

  let control: ReactNode
  if (kind === 'bool') {
    control = (
      <div className={cn(frame, 'flex h-7 items-center')}>
        <BoolCell value={value} type={column.type} readOnly={readOnly} onChange={onChange} />
      </div>
    )
  } else if (long) {
    control = (
      <textarea
        id={id}
        value={isNull ? '' : text}
        readOnly={readOnly}
        placeholder={isNull ? 'NULL' : undefined}
        rows={Math.min(8, Math.max(3, text.split('\n').length))}
        spellCheck={false}
        onChange={(event) => type(event.target.value)}
        className={cn(frame, box, 'block resize-y outline-none')}
      />
    )
  } else {
    control = (
      <div className={cn(frame, 'flex h-7 items-center')}>
        <input
          id={id}
          value={isNull ? '' : text}
          readOnly={readOnly}
          placeholder={isNull ? 'NULL' : undefined}
          spellCheck={false}
          onChange={(event) => type(event.target.value)}
          className={cn(box, 'h-full py-0')}
        />
        {picker !== null && !readOnly ? (
          <TemporalButtons picker={picker} value={isNull ? '' : text} onPick={type} />
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-w-0 items-center gap-1.5 text-xs">
        <ColumnTypeIcon type={column.type} />
        <label htmlFor={id} className="truncate font-medium text-fg">
          {column.name}
        </label>
        <span className="truncate font-mono text-2xs text-faint uppercase">
          {column.fullType || column.type}
        </span>
        {column.primaryKey === true ? (
          <span className="shrink-0 rounded bg-accent-subtle px-1 font-mono text-2xs text-accent">
            PK
          </span>
        ) : null}

        <div className="min-w-2 flex-1" />

        {dirty ? <span className="shrink-0 text-2xs font-medium text-warn">changed</span> : null}
        <label className="flex shrink-0 items-center gap-1 text-2xs text-muted">
          <input
            type="checkbox"
            checked={isNull}
            disabled={readOnly}
            onChange={(e) => onChange(e.target.checked ? null : text)}
            className="accent-[var(--accent)]"
          />
          NULL
        </label>
      </div>

      {control}

      {column.reference ? (
        <button
          type="button"
          onClick={() => column.reference?.onOpen(row)}
          className="flex min-w-0 items-center gap-1 self-start text-xs text-kind-relation hover:underline"
          title={`Open ${column.reference.table} narrowed to this value`}
        >
          <ArrowUpRight size={12} className="shrink-0" />
          <span className="truncate">
            {column.reference.table}.{column.reference.column}
          </span>
        </button>
      ) : null}
    </div>
  )
}

/** What a boolean is ticked from: everything a server spells a true with. */
const TRUE = /^(1|t|true|y|yes|on)$/i

/**
 * The two spellings a tick writes, taken off the value already there — a MySQL `TINYINT(1)` holds
 * `1` and `0`, PostgreSQL answers `true` and `false` — so a tick never changes how a column is
 * spelled, only what it says. A NULL has nothing to copy and is given the type's own pair.
 */
function boolPair(value: Cell, type: string): [string, string] {
  if (value !== null) {
    if (/^[01]$/.test(value)) return ['1', '0']
    if (/^[tf]$/.test(value)) return ['t', 'f']
    if (/^[TF]$/.test(value)) return ['T', 'F']
    if (/^(TRUE|FALSE)$/.test(value)) return ['TRUE', 'FALSE']
  }
  return /^TINYINT/i.test(type) ? ['1', '0'] : ['true', 'false']
}

function BoolCell({
  value,
  type,
  readOnly,
  onChange,
}: {
  value: Cell
  type: string
  readOnly: boolean
  onChange: (value: Cell) => void
}) {
  const [on, off] = boolPair(value, type)
  const checked = value !== null && TRUE.test(value.trim())

  return (
    <label
      className={cn(
        'flex h-full min-w-0 flex-1 items-center gap-2 px-2',
        !readOnly && 'cursor-pointer',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={readOnly}
        onChange={(event) => onChange(event.target.checked ? on : off)}
        className="shrink-0 accent-[var(--accent)]"
      />
      <span className={cn('min-w-0 truncate', value === null ? 'text-muted italic' : 'text-fg')}>
        {value ?? 'NULL'}
      </span>
    </label>
  )
}

/**
 * The calendar beside a date or a time: the platform's own picker over the value the field holds,
 * and **Now**. The picker is a control of its own, kept out of sight, so the field stays text — a
 * fraction of a second or a time zone a picker cannot draw is still there until something is picked.
 */
function TemporalButtons({
  picker,
  value,
  onPick,
}: {
  picker: TemporalPicker
  value: string
  onPick: (value: string) => void
}) {
  const native = useRef<HTMLInputElement>(null)

  const open = () => {
    const box = native.current
    if (!box) return
    box.value = toPicker(picker, value)
    try {
      box.showPicker()
    } catch {
      box.focus()
    }
  }

  return (
    <span className="relative flex shrink-0 items-center">
      <input
        ref={native}
        type={picker}
        step={picker === 'date' ? undefined : 1}
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          if (event.target.value !== '') onPick(fromPicker(event.target.value))
        }}
        className="pointer-events-none absolute right-0 bottom-0 h-0 w-0 opacity-0"
      />
      <button
        type="button"
        title={picker === 'time' ? 'Pick a time' : 'Pick a date'}
        onClick={open}
        className="rounded p-0.5 text-faint hover:bg-hover hover:text-fg"
      >
        <Calendar size={12} />
      </button>
      <button
        type="button"
        title="Now"
        onClick={() => onPick(nowText(picker))}
        className="mr-1 rounded p-0.5 text-faint hover:bg-hover hover:text-fg"
      >
        <Clock3 size={12} />
      </button>
    </span>
  )
}

/**
 * The row as one JSON object keyed by column name — see `recordJson.ts` for how it is spelled and
 * read back — drawn in the Cell Editor's own JSON view: numbered lines, the keys in a colour apart
 * from the values they name, and a fold arrow beside every object and array, a `json` column being
 * written in as the object it holds. **Format** lays the text out again; text that does not parse
 * is not laid out, and says why under the box.
 */
function RecordJson({
  columns,
  row,
  editable,
  laps,
  onChange,
}: {
  columns: readonly ResultColumn[]
  row: readonly Cell[]
  editable: boolean
  /** How many times Format has been pressed; a new count lays the text out again. */
  laps: number
  onChange: (column: number, value: Cell) => void
}) {
  const names = useMemo(() => columns.map((column) => column.name), [columns])
  const shown = useMemo(() => spellRecord(names, row), [names, row])
  const [text, setText] = useState(shown)
  const [basis, setBasis] = useState(shown)
  const [problem, setProblem] = useState<string | null>(null)

  // The row moved under the box — another row was focused, the grid was typed into, Discard was
  // pressed. Keep the reader's own layout where it already says exactly that, and lay it out again
  // where it does not.
  if (shown !== basis) {
    setBasis(shown)
    const read = readRecord(names, text)
    if (
      read.error !== undefined ||
      read.values.some((value, at) => changes(value, row[at] ?? null))
    ) {
      setText(shown)
      setProblem(null)
    }
  }

  const type = (next: string) => {
    setText(next)
    const read = readRecord(names, next)
    setProblem(read.error ?? null)
    if (read.error !== undefined) return

    read.values.forEach((value, at) => {
      if (changes(value, row[at] ?? null)) onChange(at, value)
    })
  }

  // Format was pressed. JSON that does not parse is left exactly as typed and says why.
  const [lap, setLap] = useState(laps)
  if (lap !== laps) {
    setLap(laps)
    const read = readRecord(names, text)
    setProblem(read.error ?? null)
    if (read.error === undefined) setText(layJSON(text))
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col">
        <DocumentView text={text} notation="json" wrap onChange={editable ? type : undefined} />
      </div>
      {problem !== null ? (
        <p className="shrink-0 border-t border-line px-3 py-1 text-xs text-danger">{problem}</p>
      ) : null}
    </div>
  )
}
