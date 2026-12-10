import { useState, type KeyboardEvent } from 'react'
import { ArrowUpRight } from 'lucide-react'

import type { Cell } from '@/bridge/tables'
import { ColumnTypeIcon } from '@/features/results/columnType'
import type { ResultColumn } from '@/features/results/resultSet'
import { cn } from '@/lib/cn'
import { Empty } from '@/shared/ui/Empty'

/** Past this, or with a line break in it, a value is typed into a box that wraps rather than a line. */
const LONG_VALUE = 60

interface RecordPanelProps {
  /** The columns the grid draws, in its order — each carrying the reference it points along. */
  columns: readonly ResultColumn[]
  /** The focused row's cells in that same order, or `null` when nothing is focused. */
  row: readonly Cell[] | null
  /** Which record of the whole table that is, counted from one. */
  record: number
  /** Why nothing can be typed, or `undefined` where the row can be written back. */
  readOnly?: string | undefined
  isDirty: (column: number) => boolean
  /** Stages a value exactly as an edit in the grid's own cell does — Apply is the footer's. */
  onChange: (column: number, value: Cell) => void
}

/**
 * **One row read down the page** — every field of the focused row with its name and its type above
 * it, which is what a forty-column table is unreadable as across. It is a *form*, not a second grid:
 * there is one row in it and no columns to sort, select or drag, which is why it is fields and not a
 * `ResultGrid`.
 *
 * It **stages** what is typed through the same `setCell` the grid's own cells do, so a value changed
 * here is the dirty cell in the grid, the same Apply writes it and the same Discard drops it. A field
 * is committed when it is left or when Enter is pressed — a key press per letter would stage a write
 * per letter. A foreign key draws the table it points at as a link that opens it **narrowed to this
 * row's value**, the gesture the grid's cell menu offers.
 */
export function RecordPanel({
  columns,
  row,
  record,
  readOnly,
  isDirty,
  onChange,
}: RecordPanelProps) {
  if (row === null) {
    return <Empty title="No row selected" hint="Click a row in the grid to read it down the page." />
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-bar px-3">
        <span className="text-xs font-medium tracking-wide text-muted uppercase">Record</span>
        <span className="font-mono text-xs text-fg tabular-nums">#{record}</span>
        {readOnly ? (
          <span className="ml-auto truncate text-2xs text-muted" title={readOnly}>
            Read-only
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <div className="flex flex-col gap-3">
          {columns.map((column, at) => (
            <Field
              // A new row is a new set of drafts: what was half-typed against one row is never
              // carried onto the next one the reader clicks.
              key={`${record}:${column.name}`}
              column={column}
              value={row[at] ?? null}
              row={row}
              dirty={isDirty(at)}
              readOnly={readOnly !== undefined || column.readOnly === true}
              onCommit={(value) => onChange(at, value)}
            />
          ))}
        </div>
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
  onCommit,
}: {
  column: ResultColumn
  value: Cell
  row: readonly Cell[]
  dirty: boolean
  readOnly: boolean
  onCommit: (value: Cell) => void
}) {
  const [draft, setDraft] = useState<string>(value ?? '')
  const [touched, setTouched] = useState(false)
  const id = `record-${column.name}`
  const long = (value ?? '').length > LONG_VALUE || (value ?? '').includes('\n')

  const commit = () => {
    if (!touched) return
    setTouched(false)
    if (draft !== (value ?? '')) onCommit(draft)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') commit()
    if (event.key === 'Escape') {
      setDraft(value ?? '')
      setTouched(false)
    }
  }

  const box = cn(
    'w-full rounded-md border bg-canvas px-2 py-1 data-font text-fg outline-none',
    'focus:border-accent focus:ring-1 focus:ring-accent',
    'placeholder:text-muted placeholder:italic',
    dirty ? 'border-warn' : 'border-line-strong',
    readOnly && 'cursor-default bg-panel',
  )

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-w-0 items-center gap-1.5 text-xs">
        <ColumnTypeIcon type={column.type} />
        <span className="truncate font-medium text-fg">{column.name}</span>
        <span className="truncate font-mono text-2xs text-muted">{column.fullType || column.type}</span>
        {column.primaryKey ? (
          <span className="shrink-0 rounded border border-grid-key px-1 text-2xs font-medium text-grid-key">
            PK
          </span>
        ) : null}
        {dirty ? <span className="ml-auto shrink-0 text-2xs font-medium text-warn">changed</span> : null}
      </label>

      {long ? (
        <textarea
          id={id}
          value={draft}
          readOnly={readOnly}
          placeholder={value === null ? 'NULL' : undefined}
          rows={Math.min(8, Math.max(3, draft.split('\n').length))}
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value)
            setTouched(true)
          }}
          onBlur={commit}
          className={cn(box, 'resize-y')}
        />
      ) : (
        <input
          id={id}
          value={draft}
          readOnly={readOnly}
          placeholder={value === null ? 'NULL' : undefined}
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value)
            setTouched(true)
          }}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className={cn(box, 'h-7')}
        />
      )}

      <div className="flex items-center gap-2">
        {column.reference ? (
          <button
            type="button"
            onClick={() => column.reference?.onOpen(row)}
            className="flex min-w-0 items-center gap-1 text-xs text-kind-relation hover:underline"
            title={`Open ${column.reference.table} narrowed to this value`}
          >
            <ArrowUpRight size={12} className="shrink-0" />
            <span className="truncate">
              {column.reference.table}.{column.reference.column}
            </span>
          </button>
        ) : null}

        {!readOnly && value !== null ? (
          <button
            type="button"
            onClick={() => {
              setDraft('')
              setTouched(false)
              onCommit(null)
            }}
            className="ml-auto shrink-0 rounded px-1 text-2xs text-muted hover:bg-hover hover:text-fg"
          >
            Set NULL
          </button>
        ) : null}
      </div>
    </div>
  )
}
