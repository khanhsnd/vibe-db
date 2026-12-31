import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { Cell } from '@/bridge/tables'
import { isMoving } from '@/shared/theme/motion'

/** One screenful: the rows past it are not on the screen to be seen arriving. */
export const DEALT_ROWS = 24
const DEAL_MS = 750

/**
 * Whether the rows are being dealt in. They are once as a grid is first filled, and once more for
 * each new `on` — a different read, rather than another page, order or refresh of the one in front,
 * which put rows under a reader who is already reading. `seen` is a tab come back to: its grid is
 * mounted again, and its rows are the ones it was left on.
 */
export function useDeal(
  rows: readonly Cell[][],
  { on, seen, enabled }: { on: unknown; seen: boolean; enabled: boolean },
): boolean {
  const due = useRef(!seen)
  const lastOn = useRef(on)
  const [dealing, setDealing] = useState(false)

  useLayoutEffect(() => {
    if (lastOn.current === on) return
    lastOn.current = on
    due.current = true
  }, [on])

  useLayoutEffect(() => {
    if (!enabled || !due.current || rows.length === 0) return
    due.current = false
    if (isMoving()) setDealing(true)
  }, [rows, enabled])

  // Taken off again, or every row scrolled to later would arrive the same way.
  useEffect(() => {
    if (!dealing) return
    const settled = setTimeout(() => setDealing(false), DEAL_MS)
    return () => clearTimeout(settled)
  }, [dealing])

  return dealing
}
