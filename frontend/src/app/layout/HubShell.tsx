import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Archive, CalendarClock, Layers, Plus, SquareTerminal, Terminal } from 'lucide-react'

import { engineInfo, environmentInfo } from '@/bridge/connections'
import { providerInfo } from '@/bridge/objects'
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
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import { SearchDataBox } from './SearchDataBox'
import { ConsoleDrawer } from './ConsoleDrawer'
import { HubObjectStrip } from './HubObjectStrip'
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

/** The console drawer opens a third of a laptop screen tall. */
const DRAWER_HEIGHT = 260

const STATUS_WORDS = {
  idle: 'Not connected',
  connecting: 'Connecting…',
  connected: 'Connected',
  error: 'Failed to connect',
} as const

/**
 * **Connection Hub** — every saved connection as a tile down the left edge, and the tree beside it
 * narrowed to the one picked. It is a *view* of the same tree: picking a tile filters what the
 * sidebar draws and, for a shut connection, presses the caret the tree's own row would have — so
 * dialling, expanding and every menu are the tree's, unchanged.
 *
 * The window is **outlined in the environment colour** of the connection in front, the one place
 * on screen too large to overlook — production in particular.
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
    if (root.status !== 'connected' || !sidebar.expanded.has(root.id)) sidebar.onToggle(root)
    sidebar.onSelect(root, 'replace')
  }

  const env = environmentInfo(status.environment)

  // The console follows the connection in front: the tab's, else the tile picked, else none.
  const drawer = useUIStore((s) => s.consoleDrawer)
  const toggleDrawer = useUIStore((s) => s.toggleConsoleDrawer)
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

      <div className="flex min-h-0 flex-1">
        <ConnectionHub
          roots={allRoots}
          focusId={focus?.id ?? null}
          onAll={() => setFocusId(null)}
          onPick={pick}
          onNewConnection={actions.onNewConnection}
          onNewStore={actions.onNewStore}
        />

        <Split
          id="vibe-db.shell.hub"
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
            <div className="flex h-full min-h-0 flex-col bg-panel">
              <BrowserHeading focus={focus} />
              <div className="min-h-0 flex-1">
                <Sidebar {...sidebar} roots={roots} />
              </div>
            </div>
          </SplitPanel>

          <SplitHandle orientation="horizontal" />

          <SplitPanel id="work" minSize="30%">
            <div className="flex h-full min-h-0 flex-col">
              <WorkspaceBar {...actions} status={status} />
              <HubObjectStrip />
              <Split
                id="vibe-db.shell.hub.drawer"
                orientation="vertical"
                panelIds={drawer ? ['main', 'drawer'] : ['main']}
                className="min-h-0 flex-1"
              >
                <SplitPanel id="main" minSize="25%">
                  <WorkArea onNewQuery={actions.onNewQuery} />
                </SplitPanel>

                {drawer ? (
                  <>
                    <SplitHandle orientation="vertical" />
                    <SplitPanel id="drawer" defaultSize={DRAWER_HEIGHT} minSize={120} maxSize="70%">
                      <ConsoleDrawer profileId={consoleProfile} />
                    </SplitPanel>
                  </>
                ) : null}
              </Split>
            </div>
          </SplitPanel>
        </Split>
      </div>

      <TransferPanel />

      <StatusBar {...status} />

      {/* Drawn over everything and catching nothing, so the frame cannot be scrolled out of view or
          hidden by a pane that paints its own background. */}
      {env.value !== '' ? (
        <span
          aria-hidden
          style={{ borderColor: env.colour }}
          className={cn(
            'pointer-events-none absolute inset-0 z-20',
            env.guarded ? 'border-[3px]' : 'border-2',
          )}
        />
      ) : null}
    </div>
  )
}

function ConnectionHub({
  roots,
  focusId,
  onAll,
  onPick,
  onNewConnection,
  onNewStore,
}: {
  roots: TreeNode[]
  focusId: string | null
  onAll: () => void
  onPick: (root: TreeNode) => void
  onNewConnection: () => void
  onNewStore: () => void
}) {
  const openAutomation = useTabsStore((s) => s.openAutomation)

  return (
    <nav
      aria-label="Connections"
      className="flex w-16 shrink-0 flex-col items-center border-r border-line bg-bar py-2"
    >
      <Tile label="All connections" chosen={focusId === null} onClick={onAll}>
        <Layers size={18} />
      </Tile>

      <span aria-hidden className="my-2 h-px w-8 shrink-0 bg-line-strong" />

      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-y-auto py-0.5">
        {roots.map((root) => (
          <ConnectionTile
            key={root.id}
            root={root}
            chosen={root.id === focusId}
            onClick={() => onPick(root)}
          />
        ))}

        <MenuButton side="right" items={newConnectionItems(onNewConnection, onNewStore)}>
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
  onClick,
  borderColour,
  guarded = false,
  children,
}: {
  label: string
  chosen: boolean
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
        <span aria-hidden className="absolute top-2 bottom-2 -left-[13px] w-1 rounded-r-full bg-accent" />
      ) : null}
      {children}
    </button>
  )
}

function ConnectionTile({
  root,
  chosen,
  onClick,
}: {
  root: TreeNode
  chosen: boolean
  onClick: () => void
}) {
  const env = environmentInfo(root.environment ?? '')
  const status = root.status ?? 'idle'
  const kind =
    root.kind === 'store' ? providerInfo(root.provider ?? '').label : engineInfo(root.engine ?? '').label
  const label = [root.label, kind, env.value !== '' ? env.label : '', STATUS_WORDS[status]]
    .filter((part) => part !== '')
    .join(' · ')

  return (
    <Tile
      label={label}
      chosen={chosen}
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
  const env = environmentInfo(focus?.environment ?? '')

  return (
    <div className="flex h-11 shrink-0 flex-col justify-center border-b border-line px-3">
      <span className="truncate text-sm font-semibold text-fg">
        {focus ? focus.label : 'All connections'}
      </span>
      <span className="truncate text-2xs text-muted">
        {focus
          ? [
              focus.kind === 'store'
                ? providerInfo(focus.provider ?? '').label
                : engineInfo(focus.engine ?? '').label,
              env.value !== '' ? env.label : '',
              STATUS_WORDS[focus.status ?? 'idle'],
            ]
              .filter((part) => part !== '')
              .join(' · ')
          : 'Pick a tile to show one connection'}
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
      <div className="flex min-w-0 flex-1">
        <SearchDataBox onSearch={onSearchData} status={status} />
      </div>

      <PaletteButton compact />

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
