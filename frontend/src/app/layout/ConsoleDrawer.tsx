import { useMemo, useState, type ReactNode } from 'react'
import { SquareTerminal, X } from 'lucide-react'

import { namespaceOf, type Namespace } from '@/bridge/connections'
import { EngineIcon } from '@/features/connections/EngineIcon'
import { ConsoleView } from '@/features/console/ConsoleView'
import { Empty } from '@/shared/ui/Empty'
import { IconButton } from '@/shared/ui/IconButton'
import { databaseKey, useConnectionsStore } from '@/stores/connections'
import type { ConsoleTab } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

const NONE: string[] = []

/**
 * The Connection Hub's **SQL console**, in a drawer under (or beside) the work area rather than in a tab of its
 * own, so a statement can be typed against the table that is on screen above it. It *is* the
 * console — `ConsoleView`, the same transcript, the same run through the query store, the same
 * History Log — given a tab of its own that the strip never draws: one per connection, so each
 * connection's transcript survives moving between them. Its namespace is the drawer's to keep.
 */
export function ConsoleDrawer({
  profileId,
  dock,
}: {
  profileId: string
  /** The grip that moves the drawer between under the work area and beside it. */
  dock?: ReactNode
}) {
  const close = useUIStore((s) => s.toggleConsoleDrawer)
  const profile = useConnectionsStore((s) => s.profiles.find((one) => one.id === profileId))
  const sessionId = useConnectionsStore((s) => s.sessions[profileId]?.id ?? null)
  const fallback = useConnectionsStore((s) => s.activeNamespace[profileId])
  const [picked, setPicked] = useState<Record<string, Namespace>>({})

  const namespace = picked[profileId] ?? fallback ?? namespaceOf(profile?.database ?? '')
  const databases = useConnectionsStore((s) => s.databases[profileId] ?? NONE)
  const schemas = useConnectionsStore(
    (s) => s.schemas[databaseKey(profileId, namespace.database)] ?? NONE,
  )

  const tab = useMemo<ConsoleTab>(
    () => ({
      id: `drawer-console:${profileId}`,
      kind: 'console',
      title: 'Console',
      profileId,
      namespace,
    }),
    [profileId, namespace],
  )

  return (
    <section aria-label="SQL console" className="flex h-full min-h-0 flex-col bg-panel">
      <header className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-bar px-3">
        <SquareTerminal size={14} className="text-kind-routine" />
        <span className="text-sm font-medium text-fg">SQL Console</span>
        {profile ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
            <EngineIcon engine={profile.engine} />
            <span className="truncate">{profile.name}</span>
          </span>
        ) : null}
        <span className="ml-auto shrink-0 text-2xs text-muted">Ctrl ` to close</span>
        {dock}
        <IconButton label="Close console" icon={<X size={14} />} onClick={close} />
      </header>

      <div className="min-h-0 flex-1">
        {profile === undefined || sessionId === null ? (
          <Empty
            title="No connection to type at"
            hint="Pick a connected tile, or open a tab on a connection, and its console opens here."
          />
        ) : (
          <ConsoleView
            key={tab.id}
            tab={tab}
            sessionId={sessionId}
            databases={databases}
            schemas={schemas}
            engine={profile.engine}
            onRetarget={(next) => setPicked((held) => ({ ...held, [profileId]: next }))}
          />
        )}
      </div>
    </section>
  )
}
