import { TransferPanel } from '@/features/storage/TransferPanel'

import { CommandBar } from './CommandBar'
import { MenuBar } from './MenuBar'
import { ObjectStrip } from './ObjectStrip'
import type { ShellProps } from './shell'
import { Sidebar } from './Sidebar'
import { SidebarGrip, SidebarSplit } from './SidebarSplit'
import { StatusBar } from './StatusBar'
import { WorkArea } from './WorkArea'

/**
 * The window as it has always been: a menu bar, a command bar of labelled buttons with the
 * data search box in the middle, the object tree on the left (or the right — see `SidebarGrip`)
 * and the work area beside it.
 */
export function ClassicShell({ actions, status, sidebar, sidebarRef, onSidebarResize }: ShellProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <MenuBar />

      <CommandBar {...actions} status={status} />

      <SidebarSplit
        layout="classic"
        id="vibe-db.shell"
        sidebarRef={sidebarRef}
        onSidebarResize={onSidebarResize}
        className="min-h-0 flex-1"
        sidebar={<Sidebar {...sidebar} dock={<SidebarGrip layout="classic" />} />}
        work={
          <div className="flex h-full min-h-0 flex-col">
            {/* Data, Structure, Diagram and DDL while a table is in front — the Hub's own strip. */}
            <ObjectStrip />
            <div className="min-h-0 flex-1">
              <WorkArea actions={actions} />
            </div>
          </div>
        }
      />

      {/* The transfers, above the status bar and below everything else. It belongs to the **window**
          and not to a tab: a download outlives the tab it was started from, which is the first thing
          a reader finds out by closing one. */}
      <TransferPanel />

      <StatusBar {...status} />
    </div>
  )
}
