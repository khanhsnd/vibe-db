import { AppWindow, CalendarClock, Check, History, Menu, ScrollText, Settings } from 'lucide-react'

import { namespaceLabel, type Profile } from '@/bridge/connections'
import type { MenuItem } from '@/shared/ui/ContextMenu'
import { IconButton } from '@/shared/ui/IconButton'
import { MenuButton } from '@/shared/ui/MenuButton'
import { useClosedQueriesStore } from '@/stores/closedQueries'
import { useConnectionsStore } from '@/stores/connections'
import { useTabsStore, type Tab } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import { KINDS } from './TabBar'

/**
 * Everything the window does that belongs to no connection, behind one button: a query tab closed by
 * mistake, the two tabs that name no server, every tab there is, and Options.
 */
export function AppMenu() {
  const tabs = useTabsStore((s) => s.tabs)
  const activeId = useTabsStore((s) => s.activeId)
  const activate = useTabsStore((s) => s.activate)
  const openLog = useTabsStore((s) => s.openLog)
  const openAutomation = useTabsStore((s) => s.openAutomation)
  const profiles = useConnectionsStore((s) => s.profiles)
  const reopenClosed = useTabsStore((s) => s.reopenClosed)
  const closedCount = useClosedQueriesStore((s) => s.closed.size)

  const setOptionsOpen = useUIStore((s) => s.setOptionsOpen)

  const items: MenuItem[] = [
    // Drawn dead rather than left out where nothing has been closed, so the key is found before it
    // is needed — see docs/features/closed-tabs.md.
    {
      label: 'Reopen Closed Query',
      icon: <History size={13} />,
      shortcut: 'Ctrl+Shift+T',
      disabled: closedCount === 0,
      onSelect: () => reopenClosed(),
    },
    // Both of these belong to the window rather than to a connection: there is no node in the tree
    // either could hang off.
    {
      label: 'History Log',
      icon: <ScrollText size={13} />,
      separatorBefore: true,
      onSelect: openLog,
    },
    { label: 'Automation', icon: <CalendarClock size={13} />, onSelect: openAutomation },
    {
      label: 'Window',
      icon: <AppWindow size={13} />,
      separatorBefore: true,
      items: windowItems(tabs, activeId, profiles, activate),
    },
    {
      label: 'Options…',
      icon: <Settings size={13} />,
      separatorBefore: true,
      onSelect: () => setOptionsOpen(true),
    },
  ]

  return (
    <MenuButton items={items}>
      <IconButton label="Menu" icon={<Menu size={16} className="text-fg" />} />
    </MenuButton>
  )
}

/**
 * Every tab the window holds, in the order the strip draws them — what the menu's `Window` opens, and the one
 * place that names all of them at once: the strip truncates each title and scrolls the moment it
 * holds more tabs than it can draw. Picking one is exactly what clicking it in the strip is.
 */
function windowItems(
  tabs: Tab[],
  activeId: string | null,
  profiles: Profile[],
  activate: (id: string) => void,
): MenuItem[] {
  if (tabs.length === 0) return [{ label: 'No open tabs', disabled: true }]

  return tabs.map((tab) => {
    const { icon: Icon, tint } = KINDS[tab.kind]

    return {
      label: windowLabel(tab, profiles.find((one) => one.id === tab.profileId)),
      // The tab in front wears a tick where its kind's glyph goes, the way a window menu does
      // everywhere: its kind is still drawn on the tab itself, and which one the reader is on is
      // the one fact the strip stops telling them once it has scrolled.
      icon:
        tab.id === activeId ? (
          <Check size={13} className="text-accent" />
        ) : (
          <Icon size={13} className={tint} />
        ),
      onSelect: () => activate(tab.id),
    }
  })
}

/**
 * What a tab is called where there is room for it: its title, then where it is. A strip has room
 * for the title alone, so two tabs called `users` on two servers read there as one tab.
 */
function windowLabel(tab: Tab, profile: Profile | undefined): string {
  const where = [namespaceLabel(tab.namespace), profile?.name ?? ''].filter((part) => part !== '')
  return where.length === 0 ? tab.title : `${tab.title} — ${where.join(' · ')}`
}
