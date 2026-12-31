import {
  Activity,
  Archive,
  CalendarClock,
  Columns3,
  FileCode2,
  GitCompareArrows,
  List,
  Network,
  Pin,
  PinOff,
  Plus,
  ScrollText,
  Search,
  SquareTerminal,
  Table2,
  Terminal,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef } from 'react'

import { environmentInfo, namespaceLabel, type Profile } from '@/bridge/connections'
import { colourTint } from '@/features/connections/ConnectionColour'
import { EnvironmentBadge, EnvironmentStripe } from '@/features/connections/EnvironmentDot'
import { cn } from '@/lib/cn'
import { ActiveMarker } from '@/shared/ui/ActiveMarker'
import { IconButton } from '@/shared/ui/IconButton'
import { ContextMenu, type MenuItem } from '@/shared/ui/ContextMenu'
import { ICON } from '@/shared/ui/menuIcons'
import { useConnectionsStore } from '@/stores/connections'
import { useObjectStoresStore } from '@/stores/objectStores'
import { useSchemaStore } from '@/stores/schema'
import { targetLabel, useTabsStore, type Tab, type TabKind } from '@/stores/tabs'

import { tabConnection, titlesOnSeveralConnections } from './tabConnection'

const MIDDLE_BUTTON = 1
const NO_TITLES = new Set<string>()

/**
 * What a tab is, in one place: the word it is called by in full — its title is only ever the last
 * part of that — the glyph it wears, and the colour of that glyph. The colours are the tree's, so
 * a table opened from the sidebar is the same colour in the strip it lands in.
 */
export const KINDS: Record<TabKind, { label: string; icon: LucideIcon; tint: string }> = {
  query: { label: 'Query', icon: Terminal, tint: 'text-kind-routine' },
  table: { label: 'Table', icon: Table2, tint: 'text-kind-table' },
  // A bucket wears the tree's own bucket colour, for the reason every other row here wears the
  // tree's: what was opened from the sidebar reads as the thing that was opened.
  bucket: { label: 'Bucket', icon: Archive, tint: 'text-kind-bucket' },
  design: { label: 'Design', icon: Columns3, tint: 'text-kind-field' },
  // A definition wears the view's colour whichever of the three it is: what the tab holds is a
  // *declaration*, and the title beside it already says which kind.
  source: { label: 'Definition', icon: FileCode2, tint: 'text-kind-view' },
  objects: { label: 'Tables', icon: List, tint: 'text-kind-database' },
  console: { label: 'Console', icon: SquareTerminal, tint: 'text-kind-routine' },
  compare: { label: 'Compare', icon: GitCompareArrows, tint: 'text-kind-schema' },
  find: { label: 'Find in Schema', icon: Search, tint: 'text-kind-database' },
  backups: { label: 'Backups', icon: Archive, tint: 'text-kind-backup' },
  // The relation's colour, because what a diagram is *for* is the lines: the boxes are a table list
  // with room between them, and only the lines say something the tree cannot.
  diagram: { label: 'Diagram', icon: Network, tint: 'text-kind-relation' },
  log: { label: 'History Log', icon: ScrollText, tint: 'text-kind-routine' },
  // The one tab that stands for somebody rather than for something the server stores, and it wears
  // the tree's own account colour for the reason every other row here wears the tree's.
  accounts: { label: 'Users', icon: UserRound, tint: 'text-kind-account' },
  // A process is a statement in flight, so it wears the colour a *program* wears everywhere here —
  // the same one a query tab has, and the same one its row in the tree has.
  monitor: { label: 'Server Monitor', icon: Activity, tint: 'text-kind-routine' },
  // A job on the clock wears the backup's colour, because that is what all but one of them writes —
  // and the one that does not is watching a backup's worth of drift.
  automation: { label: 'Automation', icon: CalendarClock, tint: 'text-kind-backup' },
}

/**
 * `identity` is the Classic layout's strip: each tab wears its environment's chip, is washed in its
 * connection's colour, and — where two connections hold a tab of one title — names its connection.
 * The other two layouts draw the stripe alone, as they always have.
 */
export function TabBar({
  onNewQuery,
  identity = false,
}: {
  onNewQuery: () => void
  identity?: boolean
}) {
  const tabs = useTabsStore((s) => s.tabs)
  const activeId = useTabsStore((s) => s.activeId)
  const activate = useTabsStore((s) => s.activate)
  const close = useTabsStore((s) => s.close)
  const closeAll = useTabsStore((s) => s.closeAll)
  const closeOthers = useTabsStore((s) => s.closeOthers)
  const closeLeft = useTabsStore((s) => s.closeLeft)
  const closeRight = useTabsStore((s) => s.closeRight)
  const rename = useTabsStore((s) => s.rename)
  const togglePin = useTabsStore((s) => s.togglePin)
  const saveQueryAs = useTabsStore((s) => s.saveQueryAs)
  const ask = useSchemaStore((s) => s.ask)
  const profiles = useConnectionsStore((s) => s.profiles)
  const stores = useObjectStoresStore((s) => s.profiles)
  const several = identity ? titlesOnSeveralConnections(tabs) : NO_TITLES

  return (
    <div
      role="tablist"
      className="scroll-none relative flex h-9 shrink-0 items-start gap-1 overflow-x-auto px-0.5 pt-0.5"
    >
      <ActiveMarker
        track={`${activeId} ${tabs.map((tab) => tab.id).join(' ')}`}
        className="tab-marker rounded-md"
      />

      {tabs.map((tab, index) => {
        const profile = profiles.find((one) => one.id === tab.profileId)
        const connection = identity ? tabConnection(tab, profiles, stores) : null

        return (
          <TabItem
            key={tab.id}
            tab={tab}
            active={tab.id === activeId}
            environment={profile?.environment ?? ''}
            identity={
              connection === null
                ? null
                : {
                    environment: connection.environment,
                    colour: connection.colour,
                    name: several.has(tab.title) ? connection.name : '',
                  }
            }
            tooltip={tabTooltip(tab, profile)}
            onSelect={() => activate(tab.id)}
            onClose={() => close(tab.id)}
            onCloseAll={closeAll}
            onCloseOthers={() => closeOthers(tab.id)}
            onCloseLeft={() => closeLeft(tab.id)}
            onCloseRight={() => closeRight(tab.id)}
            onRename={() =>
              ask({
                kind: 'prompt',
                title: 'Rename Tab',
                label: 'Tab name',
                value: tab.title,
                submitLabel: 'Rename',
                onSubmit: async (title) => rename(tab.id, title),
              })
            }
            onTogglePin={() => togglePin(tab.id)}
            onSaveAs={() =>
              ask({
                kind: 'prompt',
                title: 'Save Query As',
                label: 'Query name',
                value: tab.title,
                submitLabel: 'Save As',
                onSubmit: async (title) => saveQueryAs(tab.id, title),
              })
            }
            hasLeft={index > 0}
            hasRight={index < tabs.length - 1}
          />
        )
      })}

      <div className="flex h-7 items-center px-1">
        <IconButton label="New query" icon={<Plus size={14} />} onClick={onNewQuery} />
      </div>
    </div>
  )
}

/**
 * Which table, which database, which server — a tab strip truncates to a name, and two tabs
 * called `users` on two connections are otherwise the same tab. It reads as lines rather than a
 * sentence because a reader is looking for one of the three facts, not reading prose.
 */
function tabTooltip(tab: Tab, profile: Profile | undefined): string {
  const named = 'table' in tab && tab.table !== ''
  const lines = [named ? `${KINDS[tab.kind].label}: ${tab.table}` : KINDS[tab.kind].label]

  // A comparison names two tables and the strip has room for neither in full, so the side that is
  // *not* the tab's own connection is spelled here — otherwise two tabs comparing `users` against
  // two different servers read as the same tab.
  if (tab.kind === 'compare') lines.push(`Against: ${targetLabel(tab.right)}`)

  if (tab.namespace.database !== '') lines.push(`Database: ${namespaceLabel(tab.namespace)}`)
  if (profile) {
    lines.push(`Connection: ${profile.name}`)
    lines.push(`Server: ${profile.user}@${profile.host}:${profile.port}`)
    if (profile.environment !== '') {
      lines.push(`Environment: ${environmentInfo(profile.environment).label}`)
    }
  }
  return lines.join('\n')
}

interface TabItemProps {
  tab: Tab
  active: boolean
  /** The connection's environment, drawn as the stripe down the tab's leading edge. */
  environment: string
  /**
   * What the Classic strip adds about the connection, or `null` everywhere else and for a tab on no
   * connection. `name` is empty unless another connection holds a tab of the same title.
   */
  identity: { environment: string; colour: string; name: string } | null
  tooltip: string
  onSelect: () => void
  onClose: () => void
  onCloseAll: () => void
  onCloseOthers: () => void
  onCloseLeft: () => void
  onCloseRight: () => void
  onRename: () => void
  onTogglePin: () => void
  onSaveAs: () => void
  hasLeft: boolean
  hasRight: boolean
}

function TabItem({
  tab,
  active,
  environment,
  identity,
  tooltip,
  onSelect,
  onClose,
  onCloseAll,
  onCloseOthers,
  onCloseLeft,
  onCloseRight,
  onRename,
  onTogglePin,
  onSaveAs,
  hasLeft,
  hasRight,
}: TabItemProps) {
  const { icon: Icon, tint } = KINDS[tab.kind]
  const where = namespaceLabel(tab.namespace)
  const wash = identity ? colourTint(identity.colour) : undefined
  // A tab naming its connection leaves the namespace to its tooltip and to the line under the
  // strip: the two would otherwise share a tab's width and both be cut short.
  const named = identity !== null && identity.name !== ''
  const self = useRef<HTMLDivElement>(null)

  // A tab brought to the front from anywhere else — the tree, a menu, a new query, a close beside
  // it — is scrolled into the strip, or the reader is looking at a tab they cannot see the name of.
  // `nearest` moves the strip only as far as it must, and not at all when the tab already shows.
  useEffect(() => {
    if (active) self.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])
  const menu: MenuItem[] = [
    { label: 'Close', icon: <X size={13} />, onSelect: onClose },
    { label: 'Close All Tabs', icon: <X size={13} />, onSelect: onCloseAll, separatorBefore: true },
    { label: 'Close All But This', icon: <X size={13} />, onSelect: onCloseOthers },
    { label: 'Close to the Left', icon: <X size={13} />, disabled: !hasLeft, onSelect: onCloseLeft },
    { label: 'Close to the Right', icon: <X size={13} />, disabled: !hasRight, onSelect: onCloseRight },
    {
      label: 'Rename…',
      icon: ICON.rename,
      shortcut: 'F2',
      onSelect: onRename,
      separatorBefore: true,
    },
    {
      label: tab.pinned ? 'Unpin Tab' : 'Pin Tab',
      icon: tab.pinned ? <PinOff size={13} /> : <Pin size={13} />,
      onSelect: onTogglePin,
    },
    {
      label: 'Save As…',
      icon: ICON.saveAs,
      disabled: tab.kind !== 'query',
      onSelect: onSaveAs,
    },
  ]

  return (
    <ContextMenu items={menu}>
      <div
        ref={self}
        role="tab"
        aria-selected={active}
        title={tooltip}
        onClick={onSelect}
        onContextMenu={onSelect}
        tabIndex={active ? 0 : -1}
        onKeyDown={(event) => {
          if (event.key !== 'F2') return
          if (event.target instanceof HTMLButtonElement) return
          event.preventDefault()
          onRename()
        }}
      // The wheel closes the tab, which is what it does to a tab everywhere. Chromium's own
      // middle-click autoscroll starts on the *press* and swallows the `auxclick` that would
      // follow, and this strip scrolls the moment it holds more tabs than it can draw — so
      // refusing the press is the whole of what keeps the gesture ours.
      onMouseDown={(e) => {
        if (e.button === MIDDLE_BUTTON) e.preventDefault()
      }}
      onAuxClick={(e) => {
        if (e.button === MIDDLE_BUTTON) onClose()
      }}
      className={cn(
        'group relative isolate flex h-7 overflow-hidden rounded-md',
        identity ? 'max-w-[320px]' : 'max-w-[260px]',
        'min-w-0 shrink-0 cursor-default items-center gap-1.5',
        'px-3 text-sm whitespace-nowrap transition-colors',
        active ? 'text-fg' : 'text-muted hover:bg-hover hover:text-fg',
      )}
      >
        {/* The connection's own colour, washed over the tab exactly as it is over the
            connection's row in the tree: behind the text and in front of the tab's background,
            so hovering and the tab in front still read through it. */}
        {wash ? (
          <span
            aria-hidden
            style={{ background: wash }}
            className="pointer-events-none absolute inset-0 -z-10"
          />
        ) : null}
        <EnvironmentStripe environment={environment} />
        {identity ? <EnvironmentBadge environment={identity.environment} short /> : null}

      {/* The tab's kind keeps its colour whether or not the tab is in front: it says what the tab
          *is*, which does not change with the selection, and a strip of grey glyphs would leave
          the reader reading every title to find the query among the tables. */}
        <Icon size={13} className={cn('shrink-0', tint)} />
        {/* Where the tab names its connection, the title is what keeps its width and the name is
            what gives way: `users` cut to `u…` beside `shop · prod-eu` names the wrong thing. */}
        <span className={cn('truncate', named ? 'max-w-[160px] shrink-0' : 'min-w-0')}>
          {tab.title}
        </span>
        {tab.pinned ? <Pin size={11} className="shrink-0 text-faint" /> : null}

      {/* Which namespace, for the reader holding two tabs on one table name. It is capped well
          under the title's share of the tab: the title is what was asked for, and this only says
          which of two the reader is looking at. */}
        {/* Which connection, said only where it is needed: when another connection holds a tab
            of this title. A strip naming every tab's connection would be twice as long to say
            what the chip and the colour already say of all the others. */}
        {identity && identity.name !== '' ? (
          <span className="min-w-0 truncate text-2xs text-muted">
            {identity.name}
          </span>
        ) : null}

        {where === '' || named ? null : (
          <span className="max-w-[84px] shrink-0 truncate font-mono text-2xs text-faint">
            {where}
          </span>
        )}

        <button
          type="button"
          aria-label={`Close ${tab.title}`}
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          className={cn(
            'ml-0.5 grid h-4 w-4 shrink-0 place-items-center rounded',
            'text-faint opacity-0 hover:bg-hover hover:text-fg',
            'group-hover:opacity-100 focus-visible:opacity-100',
            active && 'opacity-60',
          )}
        >
          <X size={11} />
        </button>
      </div>
    </ContextMenu>
  )
}
