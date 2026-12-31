import { useLayoutEffect, useRef } from 'react'

import { isMoving } from '@/shared/theme/motion'

const GLIDE_MS = 130
/** Past this the eye does not follow, and a jump to the end of a table is not a movement. */
const FARTHEST = 900

export interface CellBox {
  left: number
  top: number
  width: number
  height: number
}

/**
 * A frame that runs from the cell the focus was on to the one it is on now, and is gone when it gets
 * there. The focus itself has already moved — nothing waits for this — and because no frame is left
 * standing over the grid there is none to slide over the sticky gutter when the rows are scrolled.
 */
export function FocusGlide({ box }: { box: CellBox | null }) {
  const self = useRef<HTMLSpanElement>(null)
  const last = useRef<CellBox | null>(null)

  const { left, top, width, height } = box ?? { left: -1, top: -1, width: 0, height: 0 }

  useLayoutEffect(() => {
    const from = last.current
    last.current = left < 0 ? null : { left, top, width, height }
    if (from === null || left < 0 || !isMoving()) return

    const far = Math.hypot(left - from.left, top - from.top)
    if (far === 0 || far > FARTHEST) return

    const run = self.current?.animate(
      [
        {
          transform: `translate(${from.left}px, ${from.top}px)`,
          width: `${from.width}px`,
          opacity: 1,
        },
        { opacity: 1, offset: 0.8 },
        { transform: `translate(${left}px, ${top}px)`, width: `${width}px`, opacity: 0 },
      ],
      { duration: GLIDE_MS, easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)' },
    )
    return () => run?.cancel()
  }, [left, top, width, height])

  return (
    <span
      ref={self}
      aria-hidden
      style={{ height }}
      className="pointer-events-none absolute top-0 left-0 z-2 rounded-sm border-2 border-accent opacity-0 shadow-[0_0_14px_-2px_var(--accent)]"
    />
  )
}
