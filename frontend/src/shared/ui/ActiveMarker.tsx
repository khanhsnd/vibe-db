import { useLayoutEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

const CHOSEN = ':scope > [aria-selected="true"], :scope > [aria-pressed="true"]'

/**
 * The one shape that stands behind whichever sibling is chosen, and slides when the choice moves. It
 * reads the choice off the siblings' own `aria-selected` or `aria-pressed`, so what is announced and
 * what is drawn cannot disagree. Its parent is the positioned box it is measured in.
 *
 * `track` is anything that changes when the choice or the siblings do; a sibling that merely changes
 * width is watched for.
 */
export function ActiveMarker({ track, className }: { track: string; className?: string }) {
  const self = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)

  useLayoutEffect(() => {
    const marker = self.current
    const strip = marker?.parentElement
    if (!marker || !strip) return

    const place = () => {
      const chosen = strip.querySelector<HTMLElement>(CHOSEN)
      marker.style.opacity = chosen ? '1' : '0'
      if (!chosen) {
        placed.current = false
        return
      }
      // Its first place is where it is, not somewhere it travels to.
      if (!placed.current) marker.style.transition = 'none'
      marker.style.width = `${chosen.offsetWidth}px`
      marker.style.height = `${chosen.offsetHeight}px`
      marker.style.transform = `translate(${chosen.offsetLeft}px, ${chosen.offsetTop}px)`
      if (!placed.current) {
        void marker.offsetWidth
        marker.style.transition = ''
        placed.current = true
      }
    }

    place()
    const watch = new ResizeObserver(place)
    for (const sibling of strip.children) if (sibling !== marker) watch.observe(sibling)
    return () => watch.disconnect()
  }, [track])

  return (
    <span
      ref={self}
      aria-hidden
      className={cn('active-marker pointer-events-none absolute top-0 left-0', className)}
    />
  )
}
