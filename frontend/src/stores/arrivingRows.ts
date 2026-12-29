import type { Cell, TableColumn } from '@/bridge/tables'

/** One result set as far as it has been read. */
export interface ArrivedSet {
  columns: TableColumn[]
  rows: Cell[][]
}

/**
 * Puts a streamed run back together. A script answers with one set per statement that returned rows
 * and shows the last of them, so what is held is the set arriving and the one before it: where the
 * statement now running fails, the one before is what the reader is left with.
 */
export class ArrivingRows {
  private readonly sets = new Map<number, ArrivedSet>()
  private latest = 0

  /** A set's header, sent before its first row — and again, longer, where the documents grew it. */
  open(set: number, columns: TableColumn[]): void {
    const held = this.sets.get(set)
    if (held !== undefined) {
      held.columns = columns
      return
    }

    for (const old of this.sets.keys()) if (old !== this.latest) this.sets.delete(old)
    this.sets.set(set, { columns, rows: [] })
    this.latest = set
  }

  /** Adds a batch, and says whether it was the first of its set. */
  add(batch: Cell[][]): boolean {
    const held = this.sets.get(this.latest)
    if (held === undefined) return false

    const first = held.rows.length === 0
    for (const row of batch) held.rows.push(row)
    return first
  }

  /** The set arriving, as it stands now: a copy, so nothing on screen grows underneath the grid. */
  soFar(): ArrivedSet | null {
    const held = this.sets.get(this.latest)
    return held === undefined ? null : { columns: held.columns, rows: squared(held).slice() }
  }

  /** The rows of a set that has arrived whole. */
  rowsOf(set: number): Cell[][] {
    const held = this.sets.get(set)
    return held === undefined ? [] : squared(held)
  }
}

/** A row handed over before a column joined is short by it, and the grid reads that as a NULL. */
function squared({ columns, rows }: ArrivedSet): Cell[][] {
  for (const row of rows) while (row.length < columns.length) row.push(null)
  return rows
}
