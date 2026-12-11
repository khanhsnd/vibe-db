import { ChevronRight, Lock } from 'lucide-react'
import { Fragment } from 'react'

import { environmentInfo, namespaceLabel } from '@/bridge/connections'
import { EnvironmentBadge } from '@/features/connections/EnvironmentDot'
import { useConnectionsStore } from '@/stores/connections'
import { useObjectStoresStore } from '@/stores/objectStores'
import { useTabsStore } from '@/stores/tabs'

import { tabConnection } from './tabConnection'

/**
 * One line under the tab strip saying in full where the tab in front is: the environment written
 * out, then connection › server › namespace › what is open — washed in the environment's colour,
 * with a rule beneath it in that colour at full strength. The strip has room for a title; this is
 * the line a reader's eye crosses on its way from the tabs to the grid, which is exactly the moment
 * to see that this `users` is production's and not the laptop's.
 *
 * It says what *is*, and nothing about what will be asked: whether a statement is confirmed is the
 * Go side's answer per statement, and a promise written here would be a second copy of that rule.
 * The one thing it does add is the lock, which is the session's own `readOnly`.
 *
 * Drawn by the Classic layout only. A tab on no connection — the History Log, Automation — draws
 * nothing, since there is nowhere to say it is.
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
  const target = bucket
    ? (stores.find((one) => one.id === connection.id)?.target ?? '')
    : (sessions[connection.id]?.target ?? '')
  const readOnly = bucket
    ? (storeSessions[connection.id]?.readOnly ?? false)
    : (sessions[connection.id]?.readOnly ?? false)

  const where = bucket ? activeTab.bucket : namespaceLabel(activeTab.namespace)
  const parts = [connection.name, target, where, bucket ? '' : activeTab.title].filter(
    (part) => part !== '',
  )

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
      className="flex h-6 shrink-0 items-center gap-2 border-b border-line bg-bar px-2.5 text-xs whitespace-nowrap"
    >
      <EnvironmentBadge environment={connection.environment} />

      <span className="flex min-w-0 items-center gap-1 truncate text-muted">
        {parts.map((part, index) => (
          <Fragment key={index}>
            {index > 0 ? <ChevronRight size={11} className="shrink-0 text-faint" /> : null}
            <span
              className={
                index === 0 || index === parts.length - 1
                  ? 'truncate font-semibold text-fg'
                  : 'truncate'
              }
            >
              {part}
            </span>
          </Fragment>
        ))}
      </span>

      {readOnly ? (
        <span className="ml-auto flex shrink-0 items-center gap-1 text-warn">
          <Lock size={11} aria-hidden />
          Read-only
        </span>
      ) : null}
    </div>
  )
}
