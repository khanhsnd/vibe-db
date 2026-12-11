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
import type { SidebarSide } from '@/stores/panels'
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import { AppMark } from './AppMark'
import { SearchDataBox } from './SearchDataBox'
import { ConnectionPill } from './ConnectionPill'
import { MenuBar } from './MenuBar'
import { newConnectionItems } from './newMenu'
import type { ShellProps } from './shell'
import { Sidebar } from './Sidebar'
import { SidebarGrip, SidebarSplit, useSidebarSide } from './SidebarSplit'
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
  const side = useSidebarSide('rail')

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Two columns: the menus at their natural width, and the data search centred in what is
          left — so the search can never ride over a menu, and a narrow window shortens the box. */}
      <header className="grid h-10 shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-b border-line bg-panel px-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="pl-1">
            <AppMark />
          </span>
          <span className="mx-1 h-4 w-px shrink-0 bg-line" />
          <MenuBar embedded />
        </div>

        <div className="flex min-w-0 items-center justify-center gap-2">
          <SearchDataBox onSearch={actions.onSearchData} status={status} />
          <ConnectionPill status={status} />
        </div>
      </header>

      {/* The rail goes with the tree: on the right, the row is read from the right edge in. */}
      <div className={cn('flex min-h-0 flex-1', side === 'right' && 'flex-row-reverse')}>
        <ActivityRail {...actions} side={side} />

        <SidebarSplit
          layout="rail"
          id="vibe-db.shell.rail"
          sidebarRef={sidebarRef}
          onSidebarResize={onSidebarResize}
          className="min-h-0 min-w-0 flex-1"
          sidebar={<Sidebar {...sidebar} dock={<SidebarGrip layout="rail" />} />}
          work={<WorkArea actions={actions} />}
        />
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
  side,
}: ShellProps['actions'] & { side: SidebarSide }) {
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const openAutomation = useTabsStore((s) => s.openAutomation)
  const openLog = useTabsStore((s) => s.openLog)

  return (
    <nav
      aria-label="Activity"
      className={cn(
        'flex w-12 shrink-0 flex-col items-center gap-1 border-line bg-panel py-2',
        side === 'left' ? 'border-r' : 'border-l',
      )}
    >
      <RailButton
        label={sidebarCollapsed ? 'Show object tree' : 'Hide object tree'}
        pressed={!sidebarCollapsed}
        edge={side}
        onClick={toggleSidebar}
      >
        <FolderTree size={18} className="text-kind-table" />
      </RailButton>

      <MenuButton
        side={side === 'left' ? 'right' : 'left'}
        items={newConnectionItems(onNewConnection, onNewStore)}
      >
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
  edge = 'left',
  disabled = false,
  onClick,
  children,
  ...rest
}: {
  label: string
  pressed?: boolean
  /** The window's edge the rail is against, which is where a pressed button's bar goes. */
  edge?: SidebarSide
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
        <span
          aria-hidden
          className={cn(
            'absolute top-1.5 bottom-1.5 w-0.5 rounded-full bg-accent',
            edge === 'left' ? '-left-1.5' : '-right-1.5',
          )}
        />
      ) : null}
      {children}
    </button>
  )
}
