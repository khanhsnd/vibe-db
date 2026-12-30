import { useState, type ReactNode } from 'react'

import type { Cell } from '@/bridge/tables'
import { Button } from '@/shared/ui/Button'
import { Empty } from '@/shared/ui/Empty'
import { ErrorStrip } from '@/shared/ui/ErrorStrip'
import { Loading } from '@/shared/ui/Loading'

import { APPLY_HINT, onApplyKey } from './applyShortcut'
import type { ResultColumn } from './resultSet'
import { useWholeCell } from './useWholeCells'
import { ValueViewer } from './ValueViewer'

/**
 * What the panel opens at, and how far it may be dragged. Only the size it opens at is a look — the
 * bounds are what stop a drag leaving a panel too small to read: the floor is the panel's own
 * chrome, a 32 px header and the viewer's 28 px strip, and enough left to read one line of value.
 */
export const EDITOR_HEIGHT = 180
export const EDITOR_MIN_HEIGHT = 120

/** The same two beside the grid rather than under it: wide enough for a line of value and the header whole. */
export const EDITOR_WIDTH = 420
export const EDITOR_MIN_WIDTH = 240

interface CellEditorProps {
  column: ResultColumn
  /**
   * What the cell holds **now** — the stored value with whatever is staged on it laid over. The panel
   * edits this and nothing else: every keystroke is staged on the cell as it is typed, so there is no
   * draft of the panel's own to lose, to fall behind the grid, or to be written onto a different row
   * after a reload put another one at this position.
   */
  value: Cell
  /**
   * What the server holds for the cell, which is what Discard goes back to. Absent for a row that is
   * not on the server yet, which has nothing to go back to.
   */
  original?: Cell | undefined
  /**
   * Why the value cannot be written back, where it cannot — a line under the panel says so, and its
   * absence is what makes the panel writable. The reason is the *surface's*: a table with no primary
   * key and a result no `UPDATE` can name are not the same fact.
   */
  readOnly?: string | undefined
  busy: boolean
  /** Whether anything on the grid is staged, which is what Apply has to write. */
  pending?: boolean | undefined
  /** Stages a value on the cell, exactly as the grid's own editor does. */
  onChange?: ((value: Cell) => void) | undefined
  /** Writes everything staged — the unsaved-changes bar's Apply, from where the reader is typing. */
  onApply?: (() => void) | undefined
  /** The engine's own layout, for a value that is not JSON — see `ValueViewer.formatValue`. */
  formatValue?: ((value: string) => Promise<string>) | undefined
  /** The control that moves the panel to another side of the grid, where the surface has one. */
  dock?: ReactNode
}

/** The panel with no cell under it, which is moved about like any other. */
export function NoCellSelected({ dock }: { dock: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div className="flex h-8 shrink-0 items-center justify-end border-b border-line bg-panel px-2">
        {dock}
      </div>
      <div className="min-h-0 flex-1">
        <Empty title="No cell selected" hint="Click a cell in the grid to edit its value." />
      </div>
    </div>
  )
}

/**
 * The panel over the cell's **whole** value. The grid holds only the front of a long one, so that is
 * read first: typing over the front would write a value cut short.
 */
export function CellEditor(props: CellEditorProps) {
  const { value, error } = useWholeCell(props.value)

  if (error !== null) return <ErrorStrip error={error} />
  if (value === undefined) return <Loading />
  return <CellEditorPanel {...props} value={value} dirty={props.value !== props.original} />
}

function CellEditorPanel({
  column,
  value,
  original,
  readOnly,
  busy,
  pending = false,
  onChange,
  onApply,
  formatValue,
  dock,
  dirty: changed,
}: CellEditorProps & {
  /** Whether the cell differs from what the server holds, which only the unread cell can say. */
  dirty: boolean
}) {
  const editable = readOnly === undefined && onChange !== undefined
  const isNull = value === null

  // The text a NULL ticked off again comes back to, so ticking it on and off is not a way to lose
  // what was typed.
  const [text, setText] = useState(value ?? '')
  if (value !== null && value !== text) setText(value)

  const dirty = original !== undefined && changed

  const discard = dirty && editable && !busy ? () => onChange?.(original) : undefined

  /** Absent for exactly the reasons Apply is disabled, so the button and Ctrl+S cannot disagree. */
  const apply = pending && editable && !busy ? onApply : undefined

  return (
    <div
      onKeyDown={(event) => onApplyKey(event, apply)}
      className="flex h-full min-h-0 flex-col bg-canvas"
    >
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-panel px-2">
        <span className="min-w-0 truncate text-xs font-medium text-fg">{column.name}</span>
        <span className="shrink-0 font-mono text-2xs text-faint uppercase">
          {column.fullType || column.type}
        </span>
        {column.primaryKey === true ? (
          <span className="shrink-0 rounded bg-accent-subtle px-1 font-mono text-2xs text-accent">
            PK
          </span>
        ) : null}

        <div className="min-w-2 flex-1" />

        {/* Offered on every column, as the cell menu's own Set to NULL is: a driver that cannot
            report nullability says `false`, and a tick left off for that reason is a value the
            reader cannot reach. */}
        <label className="flex shrink-0 items-center gap-1 text-xs text-muted">
          <input
            type="checkbox"
            checked={isNull}
            disabled={!editable || busy}
            onChange={(e) => onChange?.(e.target.checked ? null : text)}
            className="accent-[var(--accent)]"
          />
          NULL
        </label>

        <Button onClick={discard} disabled={discard === undefined}>
          Discard
        </Button>
        <Button
          variant="primary"
          title={APPLY_HINT}
          onClick={apply}
          disabled={apply === undefined}
        >
          Apply
        </Button>

        {dock ? <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-line" /> : null}
        {dock}
      </div>

      {/* The panel shows the cell as it now stands, staged edits and all. Every view that is text
          is typed into — see ValueViewer — and what is typed is on the cell at once. */}
      <ValueViewer
        className="min-h-0 flex-1"
        value={isNull ? (editable ? '' : null) : value}
        columnType={column.fullType || column.type}
        onChange={editable ? onChange : undefined}
        formatValue={formatValue}
      />

      {readOnly === undefined ? null : (
        <p className="shrink-0 border-t border-line px-3 py-1 text-xs text-warn">{readOnly}</p>
      )}
    </div>
  )
}
