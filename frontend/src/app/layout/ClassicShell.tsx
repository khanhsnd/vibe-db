import { TransferPanel } from '@/features/storage/TransferPanel'

import { AmbientLight } from './AmbientLight'
import { CommandBar } from './CommandBar'
import type { ShellProps } from './shell'
import { Sidebar } from './Sidebar'
import { SidebarGrip, SidebarSplit } from './SidebarSplit'
import { StatusBar } from './StatusBar'
import { WorkArea } from './WorkArea'

/**
 * The window: a command bar of labelled buttons led by the ☰ menu, with the data search box in the middle,
 * the object tree on the left (or the right — see `SidebarGrip`) and the work area beside it.
 */
export function ClassicShell({ actions, status, sidebar, sidebarRef, onSidebarResize }: ShellProps) {
  return (
    <div className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden">
      <AmbientLight />

      <CommandBar {...actions} status={status} />

      <SidebarSplit
        id="vibe-db.shell"
        sidebarRef={sidebarRef}
        onSidebarResize={onSidebarResize}
        className="min-h-0 flex-1 px-2"
        sidebar={<Sidebar {...sidebar} dock={<SidebarGrip />} />}
        work={<WorkArea actions={actions} identity />}
      />

      {/* The transfers, above the status bar and below everything else. It belongs to the **window**
          and not to a tab: a download outlives the tab it was started from, which is the first thing
          a reader finds out by closing one. */}
      <TransferPanel />

      <StatusBar {...status} />
    </div>
  )
}
