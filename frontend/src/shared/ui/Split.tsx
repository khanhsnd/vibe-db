import type { ReactNode } from 'react'
import { Group, Panel, Separator, useDefaultLayout, usePanelRef } from 'react-resizable-panels'

import { prefs } from '@/bridge/prefs'
import { cn } from '@/lib/cn'

export { usePanelRef }
export type { PanelImperativeHandle } from 'react-resizable-panels'

export const SplitPanel = Panel

interface SplitProps {
  id: string
  orientation: 'horizontal' | 'vertical'
  panelIds: string[]
  className?: string
  children: ReactNode
}

export function Split({ id, orientation, panelIds, className, children }: SplitProps) {
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id,
    panelIds,
    storage: prefs,
    onlySaveAfterUserInteractions: true,
  })

  return (
    <Group
      id={id}
      orientation={orientation}
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
      className={className}
    >
      {children}
    </Group>
  )
}

/**
 * The line between two panels, and the thing that is dragged.
 *
 * **The highlight follows `data-separator`, not `:hover`.** The library grabs the pointer within ten
 * pixels of a one-pixel line and reports that as a state on the element — so a CSS hover rule would
 * only fire on the pixel itself, and a reader who is *already dragging* would never have seen the
 * handle light up. `focus` is the same line under the keyboard, which resizes with the arrow keys.
 */
export function SplitHandle({
  orientation,
  gap = false,
}: {
  orientation: 'horizontal' | 'vertical'
  /** Between two cards rather than two halves of one: the gap is the handle, and is blank until held. */
  gap?: boolean
}) {
  return (
    <Separator
      className={cn(
        'shrink-0 transition-colors outline-none',
        gap ? 'mx-0.5 my-4 rounded-full' : 'bg-line',
        'data-[separator=hover]:bg-accent',
        'data-[separator=active]:bg-accent',
        'data-[separator=focus]:bg-accent',
        orientation === 'horizontal'
          ? cn('cursor-col-resize', gap ? 'w-1' : 'w-px')
          : cn('cursor-row-resize', gap ? 'h-1' : 'h-px'),
      )}
    />
  )
}
