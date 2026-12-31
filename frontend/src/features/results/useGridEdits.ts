import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { toAppError, type AppError } from '@/bridge/errors'
import { tables, type Cell, type RowValue, type TableColumn } from '@/bridge/tables'
import { NOTHING_STAGED, useGridEditsStore, type PendingEdit } from '@/stores/gridEdits'
import { changeCount } from '@/stores/unsaved'

import { pendingChanges } from './pendingChanges'
import { cellKey, primaryKeyOf, type CellRef } from './resultSet'

const NO_ROWS: Cell[][] = []
const NOTHING_SAVED: Record<string, Cell> = {}
/** How long a cell the server has just taken is marked as such. */
const SAVED_MS = 1000

/** The stored table a grid's rows came from, and so what a write names. */
export interface EditTarget {
  database: string
  schema: string
  table: string
}

/** Always the *real* columns and rows, never a picker's visible subset: a write names columns. */
export interface EditSource {
  target: EditTarget
  columns: TableColumn[]
  rows: Cell[][]
}

/**
 * Holds every change to a grid until Apply writes it back: edited cells, rows added at the end, and
 * stored rows marked for deletion. A mistyped value therefore costs nothing, and one round trip per
 * keystroke is avoided. Discard drops them all; so does a fresh read, because the row numbers a
 * pending change names mean nothing in the next one.
 *
 * They live in `stores/gridEdits.ts` under `id` — the tab this grid is drawn in — because only the
 * tab in front is mounted, and a row the reader added would otherwise go down with the component
 * the moment they glanced at another tab.
 */
export function useGridEdits(
  id: string,
  source: EditSource | null,
  sessionId: string | null,
  onApplied: () => void,
) {
  const staged = useGridEditsStore((s) => s.staged[id] ?? NOTHING_STAGED)
  const { cells, drafts, deleted } = staged
  const stage = useGridEditsStore((s) => s.stage)
  const clear = useGridEditsStore((s) => s.discard)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  const [saved, setSaved] = useState(NOTHING_SAVED)

  const base = source?.rows ?? NO_ROWS
  const width = source?.columns.length ?? 0

  const discard = useCallback(() => {
    clear(id)
    setError(null)
  }, [clear, id])

  // A pending change names a row number, which means nothing in the next read — so a **new** read
  // drops them all. Coming back to the tab is not one: the rows are the rows it was left on, which
  // is the whole reason the staging is kept outside the component.
  const read = useRef(base)
  useEffect(() => {
    if (read.current === base) return
    read.current = base
    discard()
  }, [base, discard])

  // One array per set of rows, not per render: the grid draws every row from it, and a new
  // identity on every render would redraw the whole viewport under the reader.
  const rows = useMemo(() => [...overlay(base, cells), ...drafts], [base, cells, drafts])

  const dirtyKeys = useMemo(() => new Set(Object.keys(cells)), [cells])

  /** Every cell of a row that does not exist on the server yet counts as pending. */
  const isDirty = (row: number, column: number) =>
    row >= base.length || dirtyKeys.has(cellKey(row, column))

  // Kept with the value that was written, so a read that has put another row in that place is not
  // marked for it.
  const isSaved = (row: number, column: number) => {
    const key = cellKey(row, column)
    return key in saved && (rows[row]?.[column] ?? null) === saved[key]
  }

  useEffect(() => {
    if (saved === NOTHING_SAVED) return
    const forgotten = setTimeout(() => setSaved(NOTHING_SAVED), SAVED_MS)
    return () => clearTimeout(forgotten)
  }, [saved])

  const count = changeCount(staged)
  const pending = count > 0

  /** The staging as a list to be checked before it is written — see `PendingBar`. */
  const list = () => pendingChanges(source?.columns ?? [], base, staged)

  /**
   * Stages one cell. `valueType` is what that value is to be written *as*, and is set only where the
   * engine's value carries a type the reader picks — it is what makes a change of type and a change
   * of value **one** write, which on such an engine they have to be.
   */
  const setCell = (ref: CellRef, value: Cell, valueType?: string) => {
    const draft = ref.row - base.length
    if (draft >= 0) {
      stage(id, (current) => ({
        ...current,
        drafts: current.drafts.map((row, index) =>
          index === draft ? replace(row, ref.column, value) : row,
        ),
      }))
      return
    }

    const original = base[ref.row]?.[ref.column] ?? null

    stage(id, (current) => {
      const next = { ...current.cells }
      const key = cellKey(ref.row, ref.column)

      // An unchanged value is not an edit — unless it is being written as a different type, which
      // is a change to the cell that the cell's own text cannot show.
      if (value === original && valueType === undefined) delete next[key]
      else next[key] = { ref, value, ...(valueType === undefined ? {} : { valueType }) }

      return { ...current, cells: next }
    })
  }

  /**
   * What the server holds for a cell, which is what a Discard of that one cell goes back to — and
   * `undefined` for a row that is only a draft, there being nothing on the server to go back to.
   */
  const originalOf = (ref: CellRef): Cell | undefined =>
    ref.row >= base.length ? undefined : (base[ref.row]?.[ref.column] ?? null)

  /**
   * Appends a row, empty unless the surface can fill something in for the reader: `seed` is cells by
   * column index, and it exists because on some engines the reader's first act would otherwise be to
   * retype what they were already pointing at — a Redis key is added *beside* another one, so the
   * key it was added from is the name the box opens with.
   */
  const addRow = (seed?: Record<number, Cell>) =>
    stage(id, (current) => ({
      ...current,
      drafts: [...current.drafts, Array.from({ length: width }, (_, at) => seed?.[at] ?? null)],
    }))

  /**
   * Marks the given stored rows for deletion, and drops outright a row that was only ever a
   * draft — there is nothing on the server to delete. Rows rather than a range, because a
   * selection made with `Ctrl` is not one span.
   */
  const deleteRows = (rows: number[]) => {
    if (rows.length === 0) return

    stage(id, (current) => {
      const marked = new Set(current.deleted)
      const dropped = new Set<number>()

      for (const row of rows) {
        const draft = row - base.length
        if (draft >= 0) dropped.add(draft)
        else marked.add(row)
      }

      return {
        ...current,
        drafts: current.drafts.filter((_, index) => !dropped.has(index)),
        deleted: marked,
      }
    })
  }

  /**
   * Edits first, then inserts, then deletions, so an edit to a doomed row is simply skipped.
   *
   * **Each change leaves the staging the moment it is written.** There is no transaction around the
   * run, so one that fails part-way has already written everything before the failure — and left
   * staged, those would be written a second time by the next Apply: a duplicate row for every
   * insert, and `ROW_GONE` for a delete or a key rename that had already happened. What is left
   * staged after a failure is exactly what was not written.
   */
  const apply = async () => {
    if (source === null || sessionId === null) return
    const { target, columns } = source

    const unstageCell = (key: string) =>
      stage(id, (current) => {
        const next = { ...current.cells }
        delete next[key]
        return { ...current, cells: next }
      })

    setSaving(true)
    try {
      for (const edit of renamesLast(columns, Object.values(cells))) {
        const row = base[edit.ref.row]
        const column = columns[edit.ref.column]
        if (!row || !column || deleted.has(edit.ref.row)) continue

        await tables.updateCell(sessionId, {
          ...target,
          column: column.name,
          value: edit.value,
          key: primaryKeyOf(columns, row),
          ...(edit.valueType === undefined ? {} : { valueType: edit.valueType }),
        })
        const key = cellKey(edit.ref.row, edit.ref.column)
        unstageCell(key)
        setSaved((current) => ({ ...current, [key]: edit.value }))
      }

      for (const draft of drafts) {
        await tables.insertRow(sessionId, { ...target, values: filledValues(columns, draft) })
        stage(id, (current) => ({ ...current, drafts: current.drafts.filter((d) => d !== draft) }))
      }

      for (const index of deleted) {
        const row = base[index]
        if (row) {
          await tables.deleteRow(sessionId, { ...target, key: primaryKeyOf(columns, row) })
        }
        stage(id, (current) => {
          const marked = new Set(current.deleted)
          marked.delete(index)
          return { ...current, deleted: marked }
        })
      }

      discard()
      onApplied()
    } catch (thrown) {
      setError(toAppError(thrown))
    } finally {
      setSaving(false)
    }
  }

  return {
    rows,
    deleted,
    pending,
    count,
    list,
    saving,
    error,
    isDirty,
    isSaved,
    setCell,
    originalOf,
    addRow,
    deleteRows,
    discard,
    apply,
  }
}

/**
 * The same edits with every change to a **primary key** at the end. Each write names its row by the
 * key that row had when it was read, so a rename that went first would leave the edits after it
 * addressed to a row that is no longer there — and the engine that makes this ordinary rather than
 * exotic is the one whose primary key *is* the value the reader types: renaming a Redis key and
 * changing what it holds is one press of Apply. The sort is stable, so nothing else moves.
 */
function renamesLast(columns: TableColumn[], edits: PendingEdit[]): PendingEdit[] {
  const renames = (edit: PendingEdit) =>
    columns[edit.ref.column]?.primaryKey === true ? 1 : 0

  return [...edits].sort((a, b) => renames(a) - renames(b))
}

function replace(row: Cell[], column: number, value: Cell): Cell[] {
  return row.map((cell, index) => (index === column ? value : cell))
}

function overlay(rows: Cell[][], edits: Record<string, PendingEdit>): Cell[][] {
  const pending = Object.values(edits)
  if (pending.length === 0) return rows

  const next = rows.map((row) => [...row])
  for (const edit of pending) {
    const row = next[edit.ref.row]
    if (row) row[edit.ref.column] = edit.value
  }
  return next
}

/**
 * Only the cells actually filled in travel with an insert, so a column left alone takes the
 * server's own default rather than an explicit NULL.
 */
function filledValues(columns: TableColumn[], row: Cell[]): RowValue[] {
  return columns.flatMap((column, index) => {
    const value = row[index] ?? null
    return value === null ? [] : [{ column: column.name, value }]
  })
}
