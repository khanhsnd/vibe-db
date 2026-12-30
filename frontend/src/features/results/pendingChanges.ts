import type { Cell, TableColumn } from '@/bridge/tables'
import type { StagedEdits } from '@/stores/gridEdits'

import { cellPreview, cellText } from './resultSet'

/** One staged change, said the way a reader would check it. */
export interface PendingChange {
  id: string
  kind: 'edit' | 'add' | 'delete'
  /** Which row: its key's values, or empty for a row the server has not got yet. */
  row: string
  /** The cells the change sets, old value beside new. A deletion sets none. */
  cells: { column: string; from: string | null; to: string }[]
}

/** The staging of one grid as a list, in the order Apply writes it: edits, inserts, deletions. */
export function pendingChanges(
  columns: TableColumn[],
  rows: Cell[][],
  { cells, drafts, deleted }: StagedEdits,
): PendingChange[] {
  const edited = new Map<number, PendingChange>()
  for (const { ref, value } of Object.values(cells)) {
    // Apply skips an edit to a row that is going anyway, so the list does not promise it.
    if (deleted.has(ref.row)) continue

    const change = edited.get(ref.row) ?? {
      id: `edit:${ref.row}`,
      kind: 'edit' as const,
      row: rowName(columns, rows[ref.row] ?? []),
      cells: [],
    }
    change.cells.push({
      column: columns[ref.column]?.name ?? '',
      from: shown(rows[ref.row]?.[ref.column] ?? null),
      to: shown(value),
    })
    edited.set(ref.row, change)
  }

  const added = drafts.map((draft, at): PendingChange => ({
    id: `add:${at}`,
    kind: 'add',
    row: '',
    cells: columns.flatMap((column, index) => {
      const value = draft[index] ?? null
      return value === null ? [] : [{ column: column.name, from: null, to: shown(value) }]
    }),
  }))

  const removed = [...deleted].map((row): PendingChange => ({
    id: `delete:${row}`,
    kind: 'delete',
    row: rowName(columns, rows[row] ?? []),
    cells: [],
  }))

  return [...edited.values(), ...added, ...removed]
}

function rowName(columns: TableColumn[], row: Cell[]): string {
  return columns
    .flatMap((column, at) =>
      column.primaryKey ? [`${column.name} ${shown(row[at] ?? null)}`] : [],
    )
    .join(', ')
}

const shown = (value: Cell) => cellPreview(value === '' ? "''" : cellText(value))
