import { ChevronRight, Lock } from 'lucide-react'
import { Fragment } from 'react'

import { environmentInfo, namespaceLabel } from '@/bridge/connections'
import { EnvironmentBadge } from '@/features/connections/EnvironmentDot'
import { HeaderSlot } from '@/shared/ui/HeaderSlot'
import { useConnectionsStore } from '@/stores/connections'
import { useObjectStoresStore } from '@/stores/objectStores'
import { useTabsStore } from '@/stores/tabs'

import { tabConnection } from './tabConnection'

/**
 * The line under the tab strip: what the tab in front shows, large, then its environment and the
 * connection and namespace it is on — washed in the environment's colour, with a rule beneath it in
 * that colour at full strength. The strip has room for a title; this is the line a reader's eye
 * crosses on its way from the tabs to the grid, which is exactly the moment to see that this `users`
 * is production's and not the laptop's.
 *
 * Its other end is a `HeaderSlot`, where the surface in front puts its own toolbar, so naming a table
 * and acting on it cost one row rather than two.
 *
 * It says what *is*, and nothing about what will be asked: whether a statement is confirmed is the
 * Go side's answer per statement, and a promise written here would be a second copy of that rule.
 * The one thing it does add is the lock, which is the session's own `readOnly`.
 *
 * A tab on no connection — the History Log, Automation — draws nothing, since there is nowhere to
 * say it is.
 */
export function TabContext() {
  const activeTab = useTabsStore((s) => s.tabs.find((t) => t.id === s.activeId) ?? null)
  const profiles = useConnectionsStore((s) => s.profiles)
  const sessions = useConnectionsStore((s) => s.sessions)
  const stores = useObjectStoresStore((s) => s.profiles)
  const storeSessions = useObjectStoresStore((s) => s.sessions)

  if (activeTab === null) return null
  const connection = tabConnection(activeTab, profiles, stores)
  if (connection === null) return null

  const bucket = activeTab.kind === 'bucket'
  const readOnly = bucket
    ? (storeSessions[connection.id]?.readOnly ?? false)
    : (sessions[connection.id]?.readOnly ?? false)

  const where = namespaceLabel(activeTab.namespace)
  const title = bucket ? activeTab.bucket : activeTab.title
  const parts = [connection.name, bucket ? '' : where].filter((part) => part !== '')

  const env = environmentInfo(connection.environment)
  const marked = env.value !== ''

  return (
    <div
      aria-label="Where this tab is"
      style={
        marked
          ? {
              background: `color-mix(in srgb, ${env.colour} var(--env-tint), var(--surface-canvas))`,
              borderBottomColor: env.colour,
            }
          : undefined
      }
      className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-panel px-3 py-1 whitespace-nowrap"
    >
      <h2 title={title} className="max-w-[24rem] min-w-0 truncate text-heading font-semibold text-fg">
        {title}
      </h2>

      <EnvironmentBadge environment={connection.environment} />

      <span className="flex min-w-0 items-center gap-1 truncate text-sm text-muted">
        {parts.map((part, index) => (
          <Fragment key={index}>
            {index > 0 ? <ChevronRight size={11} className="shrink-0" /> : null}
            <span className="truncate">{part}</span>
          </Fragment>
        ))}
      </span>

      {readOnly ? (
        <span className="flex shrink-0 items-center gap-1 text-xs text-warn">
          <Lock size={11} aria-hidden />
          Read-only
        </span>
      ) : null}

      <HeaderSlot className="ml-auto flex min-w-0 flex-wrap items-center justify-end" />
    </div>
  )
}
