import { useEffect, useMemo, useState } from 'react'

import { toAppError, type AppError } from '@/bridge/errors'
import type { Cell } from '@/bridge/tables'
import { isShortened, longValues } from '@/bridge/values'

const NONE: ReadonlyMap<string, string> = new Map()

/**
 * Cells as they *are*, for a surface that reads or writes a value rather than drawing one: the grid
 * holds only the front of a long one — see `bridge/values`. `cells` is `null` while any of them is
 * on its way, and the same array back where none was shortened.
 *
 * What has been read is kept while the cells still name it, so typing in one field of a row does not
 * send for the others again.
 */
export function useWholeCells(cells: readonly Cell[]): {
  cells: readonly Cell[] | null
  error: AppError | null
} {
  const [known, setKnown] = useState(NONE)
  const [error, setError] = useState<AppError | null>(null)

  const wanted = cells.filter(isShortened)
  const asked = wanted.filter((cell) => !known.has(cell)).join('')

  useEffect(() => {
    setError(null)
    if (asked === '') return

    let active = true
    longValues
      .load(wanted.filter((cell) => !known.has(cell)))
      .then((read) => {
        if (!active) return
        for (const cell of wanted) {
          const held = known.get(cell)
          if (held !== undefined) read.set(cell, held)
        }
        setKnown(read)
      })
      .catch((thrown: unknown) => {
        if (active) setError(toAppError(thrown))
      })

    return () => {
      active = false
    }
    // `asked` is what is missing, spelled out: the arrays beside it are new on every render.
  }, [asked])

  const whole = useMemo(() => {
    if (!cells.some(isShortened)) return cells
    if (cells.some((cell) => isShortened(cell) && !known.has(cell))) return null
    return cells.map((cell) => (cell === null ? null : (known.get(cell) ?? cell)))
  }, [cells, known])

  return { cells: whole, error }
}

/** The same for one cell; `undefined` while it is on its way. */
export function useWholeCell(cell: Cell): { value: Cell | undefined; error: AppError | null } {
  const { cells, error } = useWholeCells(useMemo(() => [cell], [cell]))
  return { value: cells === null ? undefined : (cells[0] ?? null), error }
}
