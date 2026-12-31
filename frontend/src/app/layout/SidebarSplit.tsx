import type { ReactNode } from 'react'
import { PanelLeft, PanelRight } from 'lucide-react'

import { Split, SplitHandle, SplitPanel } from '@/shared/ui/Split'
import { usePanelsStore, type SidebarSide } from '@/stores/panels'

import { DockGrip, type DockZone } from '@/shared/ui/PanelDock'
import {
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  type ShellProps,
} from './shell'

const SIDEBAR_ZONES: ReadonlyArray<DockZone<SidebarSide>> = [
  { id: 'left', label: 'Tree on the left', rect: [0, 0, 0.5, 1] },
  { id: 'right', label: 'Tree on the right', rect: [0.5, 0, 1, 1] },
]

/**
 * The grip in the tree's own bar: pressed, it sends the tree to the other edge; dragged, it is let
 * go over the half of the window it should sit in.
 */
export function SidebarGrip() {
  const side = usePanelsStore((s) => s.sidebar)
  const setSidebar = usePanelsStore((s) => s.setSidebar)
  const other: SidebarSide = side === 'left' ? 'right' : 'left'

  return (
    <DockGrip
      label={`Move the tree to the ${other} — or drag it to either side`}
      current={side}
      next={other}
      zones={SIDEBAR_ZONES}
      onMove={setSidebar}
      icon={side === 'left' ? <PanelRight size={14} /> : <PanelLeft size={14} />}
    />
  )
}

/**
 * The tree and the work area side by side, in whichever order the reader put them. Each side keeps
 * a width of its own (`<id>` and `<id>.right`), and the group is remounted when the side changes,
 * since the order of a group's panels is fixed when it is first drawn.
 */
export function SidebarSplit({
  id,
  sidebarRef,
  onSidebarResize,
  sidebar,
  work,
  className,
}: {
  id: string
  sidebarRef: ShellProps['sidebarRef']
  onSidebarResize: ShellProps['onSidebarResize']
  sidebar: ReactNode
  work: ReactNode
  className: string
}) {
  const side = usePanelsStore((s) => s.sidebar)

  const tree = (
    <SplitPanel
      key="sidebar"
      id="sidebar"
      panelRef={sidebarRef}
      collapsible
      collapsedSize={0}
      defaultSize={SIDEBAR_DEFAULT_WIDTH}
      minSize={SIDEBAR_MIN_WIDTH}
      maxSize={SIDEBAR_MAX_WIDTH}
      // Dragging the divider past the minimum closes the sidebar as well, so the button that
      // opens it has to hear about it from here — see `sidebarResized`.
      onResize={(size) => onSidebarResize(size.inPixels === 0)}
    >
      {sidebar}
    </SplitPanel>
  )
  const handle = <SplitHandle key="handle" orientation="horizontal" gap />
  const main = (
    <SplitPanel key="work" id="work" minSize="30%">
      {work}
    </SplitPanel>
  )

  return (
    <Split
      key={side}
      id={side === 'left' ? id : `${id}.right`}
      orientation="horizontal"
      panelIds={side === 'left' ? ['sidebar', 'work'] : ['work', 'sidebar']}
      className={className}
    >
      {side === 'left' ? [tree, handle, main] : [main, handle, tree]}
    </Split>
  )
}
