import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Archive,
  CalendarClock,
  Layers,
  PanelBottom,
  PanelRight,
  Plus,
  SquareTerminal,
  Terminal,
} from 'lucide-react'

import { environmentInfo } from '@/bridge/connections'
import { connectionSummary } from '@/features/connections/connectionSummary'
import { EngineIcon } from '@/features/connections/EngineIcon'
import { StatusDot } from '@/features/connections/StatusDot'
import type { TreeNode } from '@/features/connections/tree'
import { StoreIcon } from '@/features/storage/StoreIcon'
import { TransferPanel } from '@/features/storage/TransferPanel'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { MenuButton } from '@/shared/ui/MenuButton'
import { ICON } from '@/shared/ui/menuIcons'
import { Split, SplitHandle, SplitPanel } from '@/shared/ui/Split'
import { usePanelsStore, type DrawerSide, type SidebarSide } from '@/stores/panels'
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import { SearchDataBox } from './SearchDataBox'
import { ConnectionPill } from './ConnectionPill'
import { ConsoleDrawer } from './ConsoleDrawer'
import { HubObjectStrip } from './HubObjectStrip'
import { MenuBar } from './MenuBar'
import { newConnectionItems } from './newMenu'
import { DockGrip, type DockZone } from '@/shared/ui/PanelDock'
import type { ShellProps } from './shell'
import { Sidebar } from './Sidebar'
import { SidebarGrip, SidebarSplit, useSidebarSide } from './SidebarSplit'
import { StatusBar } from './StatusBar'
import { WindowControls } from './WindowControls'
import { WorkArea } from './WorkArea'

/** The console drawer opens a third of a laptop screen tall. */
const DRAWER_HEIGHT = 260
/** …or, beside the work area, wide enough for a statement and its answer. */
const DRAWER_WIDTH = 420

/** Where the console drawer may be let go: beside the work area, or under it. */
const DRAWER_ZONES: ReadonlyArray<DockZone<DrawerSide>> = [
  { id: 'right', label: 'Console on the right', rect: [0.6, 0, 1, 1] },
  { id: 'bottom', label: 'Console at the bottom', rect: [0, 0.5, 0.6, 1] },
]

/**
 * **Connection Hub** — every saved connection as a tile down the left edge, and the tree beside it
 * narrowed to the one picked. It is a *view* of the same tree: picking a tile filters what the
 * sidebar draws and, for a shut connection, presses the caret the tree's own row would have — so
 * dialling, expanding and every menu are the tree's, unchanged.
 *
 * The tiles and the tree go to whichever edge the reader put them (`SidebarGrip`), and the console
 * drawer under the work area or beside it (`DrawerGrip`).
 */
export function HubShell({
  actions,
  status,
  sidebar,
  allRoots,
  sidebarRef,
  onSidebarResize,
}: ShellProps) {
  const [focusId, setFocusId] = useState<string | null>(null)
  // A tile whose connection was deleted falls back to every connection rather than an empty tree.
  const focus = allRoots.find((root) => root.id === focusId) ?? null

  const roots = useMemo(
    () => (focus === null ? sidebar.roots : sidebar.roots.filter((root) => root.id === focus.id)),
    [focus, sidebar.roots],
  )

  const pick = (root: TreeNode) => {
    setFocusId(root.id)
    // A shut connection is dialled by its caret, and an open one that is folded is unfolded by it:
    // the tile is that same press, so nothing here dials anything of its own.
    const open = root.status === 'connected' || root.status === 'lost'
    if (!open || !sidebar.expanded.has(root.id)) sidebar.onToggle(root)
    sidebar.onSelect(root, 'replace')
  }

  // The console follows the connection in front: the tab's, else the tile picked, else none.
  const drawer = useUIStore((s) => s.consoleDrawer)
  const toggleDrawer = useUIStore((s) => s.toggleConsoleDrawer)
  const side = useSidebarSide('hub')
  const drawerSide = usePanelsStore((s) => s.placement.hub.drawer)
  const frontTab = useTabsStore((s) => s.tabs.find((one) => one.id === s.activeId) ?? null)
  const consoleProfile =
    frontTab !== null && frontTab.kind !== 'bucket' && frontTab.profileId !== ''
      ? frontTab.profileId
      : focus?.kind === 'connection'
        ? focus.profileId
        : ''

  // Ctrl ` opens and shuts the drawer, the key a terminal panel answers to elsewhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.code === 'Backquote') {
        event.preventDefault()
        toggleDrawer()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [toggleDrawer])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <MenuBar />

      {/* The tiles go with the tree: on the right, the row is read from the right edge in. */}
      <div className={cn('flex min-h-0 flex-1', side === 'right' && 'flex-row-reverse')}>
        <ConnectionHub
          roots={allRoots}
          focusId={focus?.id ?? null}
          side={side}
          onAll={() => setFocusId(null)}
          onPick={pick}
          onNewConnection={actions.onNewConnection}
          onNewStore={actions.onNewStore}
        />

        <SidebarSplit
          layout="hub"
          id="vibe-db.shell.hub"
          sidebarRef={sidebarRef}
          onSidebarResize={onSidebarResize}
          className="min-h-0 min-w-0 flex-1"
          sidebar={
            <div className="flex h-full min-h-0 flex-col bg-panel">
              <BrowserHeading focus={focus} />
              <div className="min-h-0 flex-1">
                <Sidebar {...sidebar} roots={roots} dock={<SidebarGrip layout="hub" />} />
              </div>
            </div>
          }
          work={
            <div className="flex h-full min-h-0 flex-col">
              <WorkspaceBar {...actions} status={status} />
              <HubObjectStrip />
              <Split
                // Each place keeps a size of its own, and a move remounts the group: the order and
                // the direction of a group's panels are fixed when it is first drawn.
                key={drawerSide}
                id={drawerSide === 'bottom' ? 'vibe-db.shell.hub.drawer' : 'vibe-db.shell.hub.drawer.right'}
                orientation={drawerSide === 'bottom' ? 'vertical' : 'horizontal'}
                panelIds={drawer ? ['main', 'drawer'] : ['main']}
                className="min-h-0 flex-1"
              >
                <SplitPanel id="main" minSize="25%">
                  <WorkArea actions={actions} />
                </SplitPanel>

                {drawer ? (
                  <>
                    <SplitHandle orientation={drawerSide === 'bottom' ? 'vertical' : 'horizontal'} />
                    <SplitPanel
                      id="drawer"
                      defaultSize={drawerSide === 'bottom' ? DRAWER_HEIGHT : DRAWER_WIDTH}
                      minSize={drawerSide === 'bottom' ? 120 : 260}
                      maxSize="70%"
                    >
                      <ConsoleDrawer profileId={consoleProfile} dock={<DrawerGrip side={drawerSide} />} />
                    </SplitPanel>
                  </>
                ) : null}
              </Split>
            </div>
          }
        />
      </div>

      <TransferPanel />

      <StatusBar {...status} />

    </div>
  )
}

/** The console drawer's grip: pressed, it moves the drawer between under and beside the work area. */
function DrawerGrip({ side }: { side: DrawerSide }) {
  const setDrawer = usePanelsStore((s) => s.setDrawer)
  const other: DrawerSide = side === 'bottom' ? 'right' : 'bottom'

  return (
    <DockGrip
      label={`Move the console to the ${other} — or drag it there`}
      current={side}
      next={other}
      zones={DRAWER_ZONES}
      onMove={(to) => setDrawer('hub', to)}
      icon={side === 'bottom' ? <PanelRight size={14} /> : <PanelBottom size={14} />}
    />
  )
}

function ConnectionHub({
  roots,
  focusId,
  side,
  onAll,
  onPick,
  onNewConnection,
  onNewStore,
}: {
  roots: TreeNode[]
  focusId: string | null
  side: SidebarSide
  onAll: () => void
  onPick: (root: TreeNode) => void
  onNewConnection: () => void
  onNewStore: () => void
}) {
  const openAutomation = useTabsStore((s) => s.openAutomation)

  return (
    <nav
      aria-label="Connections"
      className={cn(
        'flex w-16 shrink-0 flex-col items-center border-line bg-bar py-2',
        side === 'left' ? 'border-r' : 'border-l',
      )}
    >
      <Tile label="All connections" chosen={focusId === null} edge={side} onClick={onAll}>
        <Layers size={18} />
      </Tile>

      <span aria-hidden className="my-2 h-px w-8 shrink-0 bg-line-strong" />

      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-y-auto py-0.5">
        {roots.map((root) => (
          <ConnectionTile
            key={root.id}
            root={root}
            chosen={root.id === focusId}
            edge={side}
            onClick={() => onPick(root)}
          />
        ))}

        <MenuButton
          side={side === 'left' ? 'right' : 'left'}
          items={newConnectionItems(onNewConnection, onNewStore)}
        >
          <button
            type="button"
            aria-label="New connection or object store"
            title="New connection or object store"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-dashed border-line-strong text-muted transition-colors hover:border-accent hover:text-fg data-[state=open]:border-accent data-[state=open]:text-fg"
          >
            <Plus size={18} className="text-kind-database" />
          </button>
        </MenuButton>
      </div>

      <div className="flex flex-col items-center gap-1 pt-2">
        <button
          type="button"
          aria-label="Automation"
          title="Automation"
          onClick={openAutomation}
          className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-hover hover:text-fg"
        >
          <CalendarClock size={17} className="text-kind-schema" />
        </button>
        <WindowControls vertical buttonClassName="h-9 w-9" />
      </div>
    </nav>
  )
}

/** A tile on the hub. A chosen one wears an accent ring *and* an accent bar at the window's edge. */
function Tile({
  label,
  chosen,
  edge,
  onClick,
  borderColour,
  guarded = false,
  children,
}: {
  label: string
  chosen: boolean
  /** The window's edge the hub is against, which is where a chosen tile's bar goes. */
  edge: SidebarSide
  onClick: () => void
  /** The environment's colour, drawn as the tile's border so a production server is red at rest. */
  borderColour?: string | undefined
  guarded?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={chosen}
      onClick={onClick}
      style={borderColour ? { borderColor: borderColour } : undefined}
      className={cn(
        'relative grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-elevated text-muted transition-colors hover:bg-hover hover:text-fg',
        guarded ? 'border-2' : 'border',
        borderColour ? '' : 'border-line-strong',
        chosen && 'text-fg ring-2 ring-accent ring-offset-2 ring-offset-bar',
      )}
    >
      {chosen ? (
        <span
          aria-hidden
          className={cn(
            'absolute top-2 bottom-2 w-1 bg-accent',
            edge === 'left' ? '-left-[13px] rounded-r-full' : '-right-[13px] rounded-l-full',
          )}
        />
      ) : null}
      {/* What is inside catches no pointer, so a hover anywhere on the tile is the tile's — its
          name first — and never the chip's engine or the dot's status alone. */}
      <span className="pointer-events-none contents">{children}</span>
    </button>
  )
}

function ConnectionTile({
  root,
  chosen,
  edge,
  onClick,
}: {
  root: TreeNode
  chosen: boolean
  edge: SidebarSide
  onClick: () => void
}) {
  const env = environmentInfo(root.environment ?? '')
  const status = root.status ?? 'idle'

  return (
    <Tile
      label={connectionSummary(root)}
      chosen={chosen}
      edge={edge}
      onClick={onClick}
      borderColour={env.value !== '' ? env.colour : undefined}
      guarded={env.guarded}
    >
      {root.kind === 'store' ? (
        <StoreIcon provider={root.provider ?? ''} className="h-6 w-6 rounded-md p-1" />
      ) : (
        <EngineIcon engine={root.engine ?? ''} className="h-6 w-6 rounded-md p-1" />
      )}
      <span className="absolute -right-1 -bottom-1 grid place-items-center rounded-full bg-bar p-0.5">
        <StatusDot status={status} className="h-2.5 w-2.5" />
      </span>
    </Tile>
  )
}

/** What the tree beside the hub is showing: one connection by name, or all of them. */
function BrowserHeading({ focus }: { focus: TreeNode | null }) {
  // The summary leads with the name, which the line above already says in bold.
  const details = focus ? connectionSummary(focus).split(' · ').slice(1).join(' · ') : ''

  return (
    <div
      title={focus ? connectionSummary(focus) : undefined}
      className="flex h-11 shrink-0 flex-col justify-center border-b border-line px-3"
    >
      <span className="truncate text-sm font-semibold text-fg">
        {focus ? focus.label : 'All connections'}
      </span>
      <span className="truncate text-2xs text-muted">
        {focus ? details : 'Pick a tile to show one connection'}
      </span>
    </div>
  )
}

/** The bar over the work area: where the reader is, then the actions that make a new place to work. */
function WorkspaceBar({
  onNewQuery,
  onNewBucket,
  onBackup,
  onSearchData,
  status,
}: ShellProps['actions'] & { status: ShellProps['status'] }) {
  const drawer = useUIStore((s) => s.consoleDrawer)
  const toggleDrawer = useUIStore((s) => s.toggleConsoleDrawer)

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SearchDataBox onSearch={onSearchData} status={status} />
        <ConnectionPill status={status} />
      </div>

      <Button
        variant="toolbar"
        icon={<SquareTerminal size={14} className="text-kind-routine" />}
        aria-pressed={drawer}
        aria-keyshortcuts="Control+`"
        title="SQL console under the work area (Ctrl `)"
        onClick={toggleDrawer}
        className={cn(drawer && 'bg-selected')}
      >
        Console
      </Button>

      {onNewBucket !== null ? (
        <Button icon={<span className="text-kind-bucket">{ICON.bucket}</span>} onClick={onNewBucket}>
          New Bucket
        </Button>
      ) : (
        <Button icon={<Terminal size={14} className="text-kind-routine" />} onClick={onNewQuery}>
          New Query
        </Button>
      )}

      <Button
        variant="toolbar"
        icon={<Archive size={14} className="text-kind-view" />}
        disabled={onBackup === null}
        onClick={() => onBackup?.()}
      >
        Backup
      </Button>
    </div>
  )
}
