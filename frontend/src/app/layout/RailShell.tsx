import type { ReactNode } from 'react'
import {
  Archive,
  CalendarClock,
  FolderTree,
  Plus,
  ScrollText,
  Terminal,
} from 'lucide-react'

import { TransferPanel } from '@/features/storage/TransferPanel'
import { cn } from '@/lib/cn'
import { MenuButton } from '@/shared/ui/MenuButton'
import { ICON } from '@/shared/ui/menuIcons'
import { Split, SplitHandle, SplitPanel } from '@/shared/ui/Split'
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import { AppMark } from './AppMark'
import { SearchDataBox } from './SearchDataBox'
import { MenuBar } from './MenuBar'
import { newConnectionItems } from './newMenu'
import { PaletteButton } from './PaletteButton'
import {
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  type ShellProps,
} from './shell'
import { Sidebar } from './Sidebar'
import { StatusBar } from './StatusBar'
import { WindowControls } from './WindowControls'
import { WorkArea } from './WorkArea'

/** A rail button: 36 px square, so it is a target a pointer finds without aiming. */
const RAIL_BUTTON = 'h-9 w-9'

/**
 * **Activity Rail** — the menu bar and the command bar folded into one title bar, and the actions
 * that bar used to spell out in words moved to a column of icons down the left edge. What is
 * gained is height: one strip instead of two above the work area, which is a screenful of rows more
 * on a laptop. Every button here is the command bar's own callback — see `ShellActions`.
 */
export function RailShell({ actions, status, sidebar, sidebarRef, onSidebarResize }: ShellProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Three columns: the menus, the Ctrl K search in the middle of the window, and the data
          search against the right. The ends share what is left, so a narrow window shortens the
          data search before it moves the command search. */}
      <header className="grid h-10 shrink-0 grid-cols-[minmax(0,1fr)_minmax(14rem,32rem)_minmax(0,1fr)] items-center gap-3 border-b border-line bg-panel px-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="pl-1">
            <AppMark />
          </span>
          <span className="mx-1 h-4 w-px shrink-0 bg-line" />
          <MenuBar embedded />
        </div>

        <PaletteButton />

        <div className="flex min-w-0 justify-end">
          <SearchDataBox onSearch={actions.onSearchData} status={status} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <ActivityRail {...actions} />

        <Split
          id="vibe-db.shell.rail"
          orientation="horizontal"
          panelIds={['sidebar', 'work']}
          className="min-h-0 min-w-0 flex-1"
        >
          <SplitPanel
            id="sidebar"
            panelRef={sidebarRef}
            collapsible
            collapsedSize={0}
            defaultSize={SIDEBAR_DEFAULT_WIDTH}
            minSize={SIDEBAR_MIN_WIDTH}
            maxSize={SIDEBAR_MAX_WIDTH}
            onResize={(size) => onSidebarResize(size.inPixels === 0)}
          >
            <Sidebar {...sidebar} />
          </SplitPanel>

          <SplitHandle orientation="horizontal" />

          <SplitPanel id="work" minSize="30%">
            <WorkArea onNewQuery={actions.onNewQuery} />
          </SplitPanel>
        </Split>
      </div>

      <TransferPanel />

      <StatusBar {...status} />
    </div>
  )
}

function ActivityRail({
  onNewConnection,
  onNewStore,
  onNewQuery,
  onNewBucket,
  onBackup,
}: ShellProps['actions']) {
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const openAutomation = useTabsStore((s) => s.openAutomation)
  const openLog = useTabsStore((s) => s.openLog)

  return (
    <nav
      aria-label="Activity"
      className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-2"
    >
      <RailButton
        label={sidebarCollapsed ? 'Show object tree' : 'Hide object tree'}
        pressed={!sidebarCollapsed}
        onClick={toggleSidebar}
      >
        <FolderTree size={18} className="text-kind-table" />
      </RailButton>

      <MenuButton side="right" items={newConnectionItems(onNewConnection, onNewStore)}>
        <RailButton label="New connection or object store">
          <Plus size={18} className="text-kind-database" />
        </RailButton>
      </MenuButton>

      {/* One slot, two sentences — see `CommandBar`'s `onNewBucket`. */}
      {onNewBucket !== null ? (
        <RailButton label="New bucket" onClick={onNewBucket}>
          <span className="text-kind-bucket">{ICON.bucket}</span>
        </RailButton>
      ) : (
        <RailButton label="New query" onClick={onNewQuery}>
          <Terminal size={18} className="text-kind-routine" />
        </RailButton>
      )}

      <RailButton label="Backup" disabled={onBackup === null} onClick={() => onBackup?.()}>
        <Archive size={18} className="text-kind-view" />
      </RailButton>

      <span aria-hidden className="my-1 h-px w-6 bg-line" />

      <RailButton label="Automation" onClick={openAutomation}>
        <CalendarClock size={18} className="text-kind-schema" />
      </RailButton>
      <RailButton label="History log" onClick={openLog}>
        <ScrollText size={18} className="text-kind-account" />
      </RailButton>

      <div className="flex-1" />

      <WindowControls vertical buttonClassName={RAIL_BUTTON} />
    </nav>
  )
}

/**
 * One icon on the rail. Its name is its tooltip and its accessible label, since a rail has no room
 * for words. A **pressed** one — the tree, while it is shown — wears the selected surface in full
 * foreground and an accent bar against the window's edge, so it reads as "on" without leaning on
 * colour alone.
 */
function RailButton({
  label,
  pressed,
  disabled = false,
  onClick,
  children,
  ...rest
}: {
  label: string
  pressed?: boolean
  disabled?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      // Radix hands a menu's trigger its own props (`data-state`, handlers) through here.
      {...rest}
      className={cn(
        'relative grid shrink-0 place-items-center rounded-md transition-colors',
        RAIL_BUTTON,
        pressed
          ? 'bg-selected text-fg'
          : 'text-muted hover:bg-hover hover:text-fg data-[state=open]:bg-hover data-[state=open]:text-fg',
        'disabled:pointer-events-none disabled:opacity-45',
      )}
    >
      {pressed ? (
        <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-1.5 w-0.5 rounded-full bg-accent" />
      ) : null}
      {children}
    </button>
  )
}
