import { Split, SplitHandle, SplitPanel } from '@/shared/ui/Split'
import { TransferPanel } from '@/features/storage/TransferPanel'

import { CommandBar } from './CommandBar'
import { MenuBar } from './MenuBar'
import {
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  type ShellProps,
} from './shell'
import { Sidebar } from './Sidebar'
import { StatusBar } from './StatusBar'
import { WorkArea } from './WorkArea'

/**
 * The window as it has always been: a menu bar, a command bar of labelled buttons with the
 * connection banner in the middle, the object tree on the left and the work area beside it.
 */
export function ClassicShell({ actions, status, sidebar, sidebarRef, onSidebarResize }: ShellProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <MenuBar />

      <CommandBar {...actions} status={status} />

      <Split
        id="vibe-db.shell"
        orientation="horizontal"
        panelIds={['sidebar', 'work']}
        className="min-h-0 flex-1"
      >
        <SplitPanel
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
          <Sidebar {...sidebar} />
        </SplitPanel>

        <SplitHandle orientation="horizontal" />

        <SplitPanel id="work" minSize="30%">
          <WorkArea onNewQuery={actions.onNewQuery} />
        </SplitPanel>
      </Split>

      {/* The transfers, above the status bar and below everything else. It belongs to the **window**
          and not to a tab: a download outlives the tab it was started from, which is the first thing
          a reader finds out by closing one. */}
      <TransferPanel />

      <StatusBar {...status} />
    </div>
  )
}
