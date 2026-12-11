import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'

import type { TableColumn } from '@/bridge/tables'
import { cn } from '@/lib/cn'
import { TOOLBAR_CONTROL } from '@/shared/ui/Field'

interface ColumnPickerProps {
  columns: TableColumn[]
  hidden: ReadonlySet<string>
  onToggle: (name: string) => void
  /** Replaces the hidden set whole — what the `All` box at the top writes. */
  onSetHidden: (hidden: Set<string>) => void
}

/**
 * Which columns the grid draws, with a box at the top that **narrows the list** to the names holding
 * what was typed — a table of two hundred columns is otherwise a scroll to find one. The box only
 * narrows what is listed: a column it hides from the list is not hidden from the grid, and `All`
 * then acts on the columns listed and on no other.
 */
export function ColumnPicker({ columns, hidden, onToggle, onSetHidden }: ColumnPickerProps) {
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLowerCase()
  const listed =
    needle === '' ? columns : columns.filter((one) => one.name.toLowerCase().includes(needle))

  const shown = columns.filter((column) => !hidden.has(column.name)).length
  const onlyOneLeft = shown === 1
  const listedShown = listed.filter((column) => !hidden.has(column.name)).length
  const allShown = listedShown === listed.length && listed.length > 0
  const noneShown = listedShown === 0 || (needle === '' && onlyOneLeft)

  // `All` is checked with every column showing, empty with only the one the grid cannot lose, and
  // half-checked in between — a state a checkbox has only as a property, never as an attribute.
  const allBox = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = !allShown && !noneShown
  }, [allShown, noneShown])

  // Unchecking everything keeps one column, for the reason unchecking the last one is blocked: a
  // grid with no columns is a blank pane rather than a table. With the list narrowed, `All` shows or
  // hides the listed columns and leaves every other one as it was.
  const toggleAll = () => {
    const next = new Set(hidden)
    if (allShown) {
      listed.forEach((column) => next.add(column.name))
      if (next.size >= columns.length) {
        const keep = listed[0] ?? columns[0]
        if (keep) next.delete(keep.name)
      }
    } else {
      listed.forEach((column) => next.delete(column.name))
    }
    onSetHidden(next)
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-line bg-bar px-2">
        <Search size={12} className="shrink-0 text-faint" />
        <input
          value={filter}
          spellCheck={false}
          placeholder="Search columns"
          onChange={(event) => setFilter(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && filter !== '') {
              event.stopPropagation()
              setFilter('')
            }
          }}
          className={cn(TOOLBAR_CONTROL, 'w-full min-w-0 border-transparent bg-transparent px-0')}
        />
        {filter !== '' ? (
          <button
            type="button"
            title="Clear the search"
            onClick={() => setFilter('')}
            className="shrink-0 rounded text-faint hover:text-fg"
          >
            <X size={12} />
          </button>
        ) : null}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-auto py-1">
        <label className="flex h-6 cursor-default items-center gap-2 border-b border-line px-2 text-sm font-medium text-fg hover:bg-hover">
          <input
            ref={allBox}
            type="checkbox"
            checked={allShown}
            disabled={columns.length <= 1 || listed.length === 0}
            onChange={toggleAll}
            className="shrink-0 accent-[var(--accent)]"
          />
          <span className="truncate">{needle === '' ? 'All' : 'All listed'}</span>
          <span className="ml-auto shrink-0 font-mono text-2xs text-muted">
            {shown}/{columns.length}
          </span>
        </label>

        {listed.length === 0 ? (
          <p className="px-2 py-1 text-xs text-muted">No column name holds what was typed.</p>
        ) : null}

        {listed.map((column) => {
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
    </div>
  )
}
