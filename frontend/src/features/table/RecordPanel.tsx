import { useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'

import type { Cell } from '@/bridge/tables'
import { APPLY_HINT, onApplyKey } from '@/features/results/applyShortcut'
import { ColumnTypeIcon } from '@/features/results/columnType'
import type { ResultColumn } from '@/features/results/resultSet'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { Empty } from '@/shared/ui/Empty'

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
  /** Writes everything staged — the footer's ✓, from where the reader is typing. */
  onApply: () => void
  /** The control that moves the panel to another side of the grid. */
  dock?: ReactNode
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
export function RecordPanel({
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
}: RecordPanelProps) {
  const [view, setView] = useState<RecordView>('form')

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
            <RecordJson columns={columns} row={row} editable={editable} onChange={onChange} />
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
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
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
  const long = text.length > LONG_VALUE || text.includes('\n')

  const box = cn(
    'w-full rounded-md border bg-canvas px-2 py-1 data-font text-fg outline-none',
    'focus:border-accent focus:ring-1 focus:ring-accent',
    'placeholder:text-muted placeholder:italic',
    dirty ? 'border-warn' : 'border-line-strong',
    readOnly && 'cursor-default bg-panel',
  )

  const type = (next: string) => {
    setText(next)
    onChange(next)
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

      {long ? (
        <textarea
          id={id}
          value={isNull ? '' : text}
          readOnly={readOnly}
          placeholder={isNull ? 'NULL' : undefined}
          rows={Math.min(8, Math.max(3, text.split('\n').length))}
          spellCheck={false}
          onChange={(event) => type(event.target.value)}
          className={cn(box, 'resize-y')}
        />
      ) : (
        <input
          id={id}
          value={isNull ? '' : text}
          readOnly={readOnly}
          placeholder={isNull ? 'NULL' : undefined}
          spellCheck={false}
          onChange={(event) => type(event.target.value)}
          className={cn(box, 'h-7')}
        />
      )}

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

/**
 * The row as one JSON object keyed by column name. Every value crosses the wire as **text**, so
 * every value is written as a JSON string or `null` — a number shown as a number would be rounded on
 * its way to the screen past 2^53. What is typed back may be any JSON: a string or `null` is the
 * value itself, a number or a boolean is its own spelling, and an object or an array is written as
 * the JSON it is, which is what a JSON column holds.
 */
function RecordJson({
  columns,
  row,
  editable,
  onChange,
}: {
  columns: readonly ResultColumn[]
  row: readonly Cell[]
  editable: boolean
  onChange: (column: number, value: Cell) => void
}) {
  const shown = spell(columns, row)
  const [text, setText] = useState(shown)
  const [basis, setBasis] = useState(shown)
  const [problem, setProblem] = useState<string | null>(null)

  // The row moved under the box — another row was focused, the grid was typed into, Discard was
  // pressed. Keep the reader's own layout where it already says exactly that, and lay it out again
  // where it does not.
  if (shown !== basis) {
    setBasis(shown)
    const read = parse(columns, text)
    if (read.error !== undefined || spell(columns, merge(row, read.values)) !== shown) {
      setText(shown)
      setProblem(null)
    }
  }

  const type = (next: string) => {
    setText(next)
    const read = parse(columns, next)
    setProblem(read.error ?? null)
    if (read.error !== undefined) return

    read.values.forEach((value, at) => {
      if (value !== undefined && value !== (row[at] ?? null)) onChange(at, value)
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <textarea
        value={text}
        readOnly={!editable}
        spellCheck={false}
        onChange={(event) => type(event.target.value)}
        className={cn(
          'min-h-0 flex-1 resize-none bg-canvas px-3 py-2 data-font text-fg outline-none',
          !editable && 'cursor-default',
        )}
      />
      {problem !== null ? (
        <p className="shrink-0 border-t border-line px-3 py-1 text-xs text-danger">{problem}</p>
      ) : null}
    </div>
  )
}

function spell(columns: readonly ResultColumn[], row: readonly Cell[]): string {
  const record: Record<string, Cell> = {}
  columns.forEach((column, at) => {
    record[column.name] = row[at] ?? null
  })
  return JSON.stringify(record, null, 2)
}

function merge(row: readonly Cell[], values: ReadonlyArray<Cell | undefined>): Cell[] {
  return row.map((cell, at) => (values[at] === undefined ? cell : (values[at] ?? null)))
}

/**
 * The JSON typed into the box, read back as one value per column — `undefined` for a column the
 * object leaves out, which is left as it is. A key that names no column is an error rather than
 * something quietly thrown away.
 */
function parse(
  columns: readonly ResultColumn[],
  text: string,
): { values: Array<Cell | undefined>; error?: undefined } | { values?: undefined; error: string } {
  let read: unknown
  try {
    read = JSON.parse(text)
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Not valid JSON.',
    }
  }

  if (read === null || typeof read !== 'object' || Array.isArray(read)) {
    return { error: 'A record is one JSON object, keyed by column name.' }
  }

  const fields = read as Record<string, unknown>
  const unknown = Object.keys(fields).find((name) => !columns.some((one) => one.name === name))
  if (unknown !== undefined) return { error: `No column is called "${unknown}".` }

  return {
    values: columns.map((column) => {
      if (!(column.name in fields)) return undefined
      const value = fields[column.name]
      if (value === null) return null
      if (typeof value === 'string') return value
      if (typeof value === 'object') return JSON.stringify(value)
      return String(value)
    }),
  }
}
