import { useEffect, useRef } from 'react'

import type { TableColumn } from '@/bridge/tables'

interface ColumnPickerProps {
  columns: TableColumn[]
  hidden: ReadonlySet<string>
  onToggle: (name: string) => void
  /** Replaces the hidden set whole — what the `All` box at the top writes. */
  onSetHidden: (hidden: Set<string>) => void
}

export function ColumnPicker({ columns, hidden, onToggle, onSetHidden }: ColumnPickerProps) {
  const shown = columns.filter((column) => !hidden.has(column.name)).length
  const onlyOneLeft = shown === 1
  const allShown = shown === columns.length

  // `All` is checked with every column showing, empty with only the one the grid cannot lose, and
  // half-checked in between — a state a checkbox has only as a property, never as an attribute.
  const allBox = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = !allShown && !onlyOneLeft
  }, [allShown, onlyOneLeft])

  // Unchecking everything keeps the first column, for the reason unchecking the last one is
  // blocked: a grid with no columns is a blank pane rather than a table.
  const toggleAll = () =>
    onSetHidden(allShown ? new Set(columns.slice(1).map((column) => column.name)) : new Set())

  return (
    <div className="scroll-thin h-full overflow-auto bg-panel py-1">
      <label className="flex h-6 cursor-default items-center gap-2 border-b border-line px-2 text-sm font-medium text-fg hover:bg-hover">
        <input
          ref={allBox}
          type="checkbox"
          checked={allShown}
          disabled={columns.length <= 1}
          onChange={toggleAll}
          className="shrink-0 accent-[var(--accent)]"
        />
        <span className="truncate">All</span>
        <span className="ml-auto shrink-0 font-mono text-2xs text-muted">
          {shown}/{columns.length}
        </span>
      </label>

      {columns.map((column) => {
        const checked = !hidden.has(column.name)

        return (
          <label
            key={column.name}
            className="flex h-6 cursor-default items-center gap-2 px-2 text-sm text-fg hover:bg-hover"
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={checked && onlyOneLeft}
              onChange={() => onToggle(column.name)}
              className="shrink-0 accent-[var(--accent)]"
            />
            <span className="truncate">{column.name}</span>
          </label>
        )
      })}
    </div>
  )
}
