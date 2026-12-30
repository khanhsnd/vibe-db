import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/cn'

/**
 * Where a panel may be let go, as fractions of the window: `[left, top, right, bottom]`. The first
 * zone holding the pointer wins, so zones may overlap and the more specific goes first.
 */
export interface DockZone<T extends string> {
  id: T
  label: string
  rect: readonly [number, number, number, number]
}

/** Pixels the pointer travels before a press on the grip becomes a drag rather than a click. */
const DRAG_THRESHOLD = 4

function zoneAt<T extends string>(zones: ReadonlyArray<DockZone<T>>, x: number, y: number): T | null {
  const fx = x / window.innerWidth
  const fy = y / window.innerHeight
  const hit = zones.find(({ rect: [l, t, r, b] }) => fx >= l && fx <= r && fy >= t && fy <= b)
  return hit?.id ?? null
}

/**
 * The handle a panel is moved by, **two ways at once**: pressed, it sends the panel to the other
 * place it can go (`next`); dragged, it draws every place the panel can go over the window and
 * drops it on the one the pointer is let go over. `Escape` puts a drag back.
 *
 * It is pointer events and not HTML drag-and-drop, because the window's drag-and-drop belongs to
 * the host's file drop (`bridge/filedrop.ts`), which would take a panel's drag for a file's.
 */
export function DockGrip<T extends string>({
  label,
  current,
  next,
  zones,
  onMove,
  icon,
  className,
}: {
  /** The button's name and tooltip — what a press does, and that it can be dragged. */
  label: string
  current: T
  /** Where a press sends the panel. */
  next: T
  zones: ReadonlyArray<DockZone<T>>
  onMove: (to: T) => void
  icon: ReactNode
  className?: string
}) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState<T | null>(null)

  useEffect(() => {
    if (!dragging) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      start.current = null
      setDragging(false)
      setOver(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [dragging])

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    start.current = { x: event.clientX, y: event.clientY }
    dragged.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const from = start.current
    if (from === null) return
    if (!dragged.current) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < DRAG_THRESHOLD) return
      dragged.current = true
      setDragging(true)
    }
    setOver(zoneAt(zones, event.clientX, event.clientY))
  }

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    if (start.current === null) return
    start.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!dragged.current) return
    const target = zoneAt(zones, event.clientX, event.clientY)
    setDragging(false)
    setOver(null)
    if (target !== null && target !== current) onMove(target)
  }

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          start.current = null
          setDragging(false)
          setOver(null)
        }}
        // A drag ends in a click as well; only a press that went nowhere is one.
        onClick={() => {
          if (dragged.current) {
            dragged.current = false
            return
          }
          onMove(next)
        }}
        className={cn(
          'inline-grid h-6 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-md',
          'text-muted transition-colors hover:bg-hover hover:text-fg active:cursor-grabbing',
          dragging && 'bg-hover text-fg',
          className,
        )}
      >
        {icon}
      </button>

      {dragging
        ? createPortal(
            <div aria-hidden className="pointer-events-none fixed inset-0 z-50 cursor-grabbing">
              {zones.map(({ id, label: zoneLabel, rect: [l, t, r, b] }) => (
                <div
                  key={id}
                  style={{
                    left: `${l * 100}%`,
                    top: `${t * 100}%`,
                    width: `${(r - l) * 100}%`,
                    height: `${(b - t) * 100}%`,
                  }}
                  className={cn(
                    'absolute grid place-items-center p-2 transition-colors',
                    'rounded-lg border-2 border-dashed',
                    id === over
                      ? 'border-accent bg-accent-subtle/80'
                      : 'border-line-strong bg-canvas/30',
                  )}
                >
                  <span
                    className={cn(
                      'rounded-md border px-2 py-1 text-xs font-medium',
                      id === over
                        ? 'border-accent bg-accent-solid text-on-accent'
                        : 'border-line bg-elevated text-fg',
                    )}
                  >
                    {zoneLabel}
                    {id === current ? ' (here now)' : ''}
                  </span>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
