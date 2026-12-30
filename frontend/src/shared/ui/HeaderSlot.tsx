import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Slot {
  element: HTMLElement | null
  hold: (element: HTMLElement | null) => void
}

const SlotContext = createContext<Slot | null>(null)

/**
 * Lets the surface in front put its own controls on the line that names it. The line is the
 * window's and the controls are the surface's, so neither imports the other: the window draws a
 * `HeaderSlot`, the surface wraps its toolbar in `InHeader`.
 */
export function HeaderSlotProvider({ children }: { children: ReactNode }) {
  const [element, hold] = useState<HTMLElement | null>(null)
  return <SlotContext.Provider value={{ element, hold }}>{children}</SlotContext.Provider>
}

export function HeaderSlot({ className }: { className?: string }) {
  const slot = useContext(SlotContext)
  return <div ref={slot?.hold} className={className} />
}

/** Draws `children` in the header, or where it stands when there is no header to draw them in. */
export function InHeader({ children }: { children: ReactNode }) {
  const slot = useContext(SlotContext)
  return slot?.element ? createPortal(children, slot.element) : <>{children}</>
}
