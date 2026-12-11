import type { ReactNode } from 'react'
import { GripVertical, PanelBottom, PanelLeft, PanelRight, PanelTop } from 'lucide-react'

import { cn } from '@/lib/cn'
import { DockGrip, type DockZone } from '@/shared/ui/PanelDock'
import { useEditorDockStore, type EditorSide } from '@/stores/panels'

const SIDES: ReadonlyArray<{ side: EditorSide; label: string; icon: ReactNode }> = [
  { side: 'top', label: 'Cell Editor above the grid', icon: <PanelTop size={13} /> },
  { side: 'bottom', label: 'Cell Editor below the grid', icon: <PanelBottom size={13} /> },
  { side: 'left', label: 'Cell Editor left of the grid', icon: <PanelLeft size={13} /> },
  { side: 'right', label: 'Cell Editor right of the grid', icon: <PanelRight size={13} /> },
]

/** Where the grip may be let go: a band along each edge of the window, the sides first. */
const ZONES: ReadonlyArray<DockZone<EditorSide>> = [
  { id: 'left', label: 'Left', rect: [0, 0.25, 0.3, 0.75] },
  { id: 'right', label: 'Right', rect: [0.7, 0.25, 1, 0.75] },
  { id: 'top', label: 'Top', rect: [0, 0, 1, 0.25] },
  { id: 'bottom', label: 'Bottom', rect: [0, 0.75, 1, 1] },
]

const NEXT: Record<EditorSide, EditorSide> = {
  bottom: 'right',
  right: 'top',
  top: 'left',
  left: 'bottom',
}

/**
 * Where the Cell Editor sits beside the grid, chosen two ways: one of four buttons, or the grip
 * dragged over the edge of the window it should go to.
 */
export function EditorDock() {
  const side = useEditorDockStore((s) => s.side)
  const setSide = useEditorDockStore((s) => s.setSide)

  return (
    <div role="group" aria-label="Cell Editor position" className="flex shrink-0 items-center gap-0.5">
      <DockGrip
        label="Drag the Cell Editor to an edge — or press to move it round"
        current={side}
        next={NEXT[side]}
        zones={ZONES}
        onMove={setSide}
        icon={<GripVertical size={13} />}
      />
      {SIDES.map((one) => (
        <button
          key={one.side}
          type="button"
          aria-label={one.label}
          title={one.label}
          aria-pressed={one.side === side}
          onClick={() => setSide(one.side)}
          className={cn(
            'grid h-6 w-6 place-items-center rounded-md border transition-colors',
            one.side === side
              ? 'border-accent bg-accent-subtle text-accent'
              : 'border-transparent text-muted hover:bg-hover hover:text-fg',
          )}
        >
          {one.icon}
        </button>
      ))}
    </div>
  )
}
