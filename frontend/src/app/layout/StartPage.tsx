import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BookMarked, History, Plus, Terminal } from 'lucide-react'

import { engineInfo, namespaceOf, type Profile, type ProfileInput } from '@/bridge/connections'
import { queryHistory, type HistoryEntry } from '@/bridge/history'
import type { Snippet } from '@/bridge/snippets'
import { EngineIcon } from '@/features/connections/EngineIcon'
import { EnvironmentBadge } from '@/features/connections/EnvironmentDot'
import { StatusDot } from '@/features/connections/StatusDot'
import type { ConnectionStatus } from '@/features/connections/tree'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { useConnectionsStore } from '@/stores/connections'
import { useObjectStoresStore } from '@/stores/objectStores'
import { useRecentConnectionsStore } from '@/stores/recentConnections'
import { useSnippetsStore } from '@/stores/snippets'
import { useTabsStore } from '@/stores/tabs'

import { FirstRun } from './FirstRun'

const CARDS = 4
const RECENT_QUERIES = 8
const NO_HISTORY: HistoryEntry[] = []

const STATUS_WORDS: Record<ConnectionStatus, string> = {
  connected: 'Connected',
  lost: 'Connection lost',
  connecting: 'Connecting…',
  error: 'Failed',
  idle: 'Not connected',
}

export interface StartPageProps {
  /** Dials a connection the way its tree row's caret does, and selects it. */
  onOpenConnection: (profileId: string) => void
  onNewConnection: () => void
  onDraftConnection: (draft: ProfileInput) => void
  onNewStore: () => void
  onNewQuery: () => void
}

/** With nothing saved the page is one question; with anything saved it is `Recent`. */
export function StartPage(props: StartPageProps) {
  const databases = useConnectionsStore((s) => s.profiles.length)
  const stores = useObjectStoresStore((s) => s.profiles.length)

  // The list is not read yet on the first frame, and a window full of connections must not open by
  // asking for one.
  const loading = useConnectionsStore((s) => s.loading)
  if (loading && databases === 0) return null

  return databases + stores === 0 ? (
    <FirstRun onDraft={props.onDraftConnection} onNewStore={props.onNewStore} />
  ) : (
    <Recent {...props} />
  )
}

/**
 * What the work area shows with no tab open: the four connections dialled last, the statements run
 * most recently, and the snippet library. Every card is a door to something the app already does —
 * a connection card is the tree's caret, a statement or a snippet opens a query tab holding it and
 * runs nothing — so the page decides nothing of its own.
 */
function Recent({ onOpenConnection, onNewConnection, onNewQuery }: StartPageProps) {
  const profiles = useConnectionsStore((s) => s.profiles)
  const statuses = useConnectionsStore((s) => s.statuses)
  const sessions = useConnectionsStore((s) => s.sessions)
  const recentIds = useRecentConnectionsStore((s) => s.ids)
  const library = useSnippetsStore((s) => s.library)
  const openTab = useTabsStore((s) => s.open)

  const [history, setHistory] = useState<HistoryEntry[]>(NO_HISTORY)
  useEffect(() => {
    let live = true
    // The page is a view of history the app already keeps; a failed read leaves the card empty.
    queryHistory
      .list()
      .then((entries) => {
        if (live) setHistory(entries)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  // The connections dialled last, topped up from the saved list in its own order, so a new window
  // with no history still shows somewhere to start.
  const cards = useMemo(() => {
    const byId = new Map(profiles.map((profile) => [profile.id, profile]))
    const recent = recentIds.flatMap((id) => {
      const profile = byId.get(id)
      return profile ? [profile] : []
    })
    const rest = profiles.filter((profile) => !recentIds.includes(profile.id))
    return [...recent, ...rest].slice(0, CARDS)
  }, [profiles, recentIds])

  const recentQueries = useMemo(
    () => [...history].sort((a, b) => b.ranAt - a.ranAt).slice(0, RECENT_QUERIES),
    [history],
  )

  const nameOf = (profileId: string) =>
    profiles.find((profile) => profile.id === profileId)?.name ?? ''

  const openStatement = (entry: HistoryEntry) => {
    openTab({
      kind: 'query',
      title: firstWords(entry.sql),
      profileId: entry.profileId,
      namespace: namespaceOf(entry.database, entry.schema),
      sql: entry.sql,
    })
  }

  // A snippet carries no connection, so it opens on an open one of its engine if there is one, and
  // otherwise on any open one — what New Query does.
  const openSnippet = (snippet: Snippet) => {
    const open = profiles.filter((profile) => sessions[profile.id])
    const target =
      open.find((profile) => snippet.engine !== '' && profile.engine === snippet.engine) ?? open[0]
    openTab({
      kind: 'query',
      title: snippet.name,
      profileId: target?.id ?? '',
      namespace: target
        ? (useConnectionsStore.getState().activeNamespace[target.id] ??
          namespaceOf(target.database))
        : namespaceOf(''),
      sql: snippet.body,
    })
  }

  return (
    <div className="scroll-thin h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 p-6">
        <section aria-label="Recent connections" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((profile) => (
            <ConnectionCard
              key={profile.id}
              profile={profile}
              status={statuses[profile.id] ?? 'idle'}
              onOpen={() => onOpenConnection(profile.id)}
            />
          ))}
          {cards.length < CARDS ? (
            <button
              type="button"
              onClick={onNewConnection}
              className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-sm font-medium text-fg transition-colors hover:border-accent hover:bg-hover"
            >
              <Plus size={18} className="text-kind-database" />
              New Connection
            </button>
          ) : null}
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card
            className="lg:col-span-8"
            icon={<History size={15} className="text-kind-routine" />}
            title="Recent queries"
            action={
              <Button variant="toolbar" icon={<Terminal size={14} className="text-kind-routine" />} onClick={onNewQuery}>
                New Query
              </Button>
            }
          >
            {recentQueries.length === 0 ? (
              <CardEmpty>Statements you run appear here.</CardEmpty>
            ) : (
              <ul className="flex flex-col">
                {recentQueries.map((entry, at) => (
                  <li key={`${entry.ranAt}-${at}`}>
                    <button
                      type="button"
                      onClick={() => openStatement(entry)}
                      title={entry.error || entry.sql}
                      className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-hover"
                    >
                      <span
                        role="img"
                        aria-label={entry.error ? 'Failed' : 'Ran'}
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          entry.error ? 'bg-danger' : 'bg-success',
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate font-mono text-sm text-fg">
                        {oneLine(entry.sql)}
                      </span>
                      <span className="max-w-[10rem] shrink-0 truncate text-xs text-muted">
                        {nameOf(entry.profileId)}
                      </span>
                      <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted">
                        {ago(entry.ranAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            className="lg:col-span-4"
            icon={<BookMarked size={15} className="text-kind-view" />}
            title="Saved queries"
          >
            {library.length === 0 ? (
              <CardEmpty>Save a statement as a snippet from a query tab to keep it here.</CardEmpty>
            ) : (
              <ul className="flex flex-col">
                {library.map((snippet) => (
                  <li key={snippet.name}>
                    <button
                      type="button"
                      onClick={() => openSnippet(snippet)}
                      title={snippet.body}
                      className="flex w-full flex-col gap-0.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-hover"
                    >
                      <span className="flex w-full min-w-0 items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
                          {snippet.name}
                        </span>
                        {snippet.engine !== '' ? (
                          <span className="shrink-0 text-2xs text-muted">
                            {engineInfo(snippet.engine).label}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          'w-full truncate text-xs text-muted',
                          snippet.description === '' && 'font-mono',
                        )}
                      >
                        {snippet.description || oneLine(snippet.body)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function ConnectionCard({
  profile,
  status,
  onOpen,
}: {
  profile: Profile
  status: ConnectionStatus
  onOpen: () => void
}) {
  const info = engineInfo(profile.engine)
  const target = info.isFile ? profile.database : `${profile.host}:${profile.port}`

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 rounded-md border border-line bg-elevated px-2 py-0.5 text-xs font-medium text-fg">
          <EngineIcon engine={profile.engine} />
          <span className="truncate">{info.label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
          <StatusDot status={status} />
          {STATUS_WORDS[status]}
        </span>
      </div>

      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-base font-semibold text-fg">{profile.name}</h3>
          <EnvironmentBadge environment={profile.environment} />
        </div>
        <p className="selectable truncate font-mono text-xs text-muted" title={target}>
          {target}
        </p>
      </div>

      <button
        type="button"
        onClick={onOpen}
        disabled={status === 'connecting'}
        className="mt-auto h-9 rounded-lg bg-accent-subtle text-sm font-semibold text-accent-hover transition-colors hover:bg-accent-solid hover:text-on-accent disabled:opacity-60"
      >
        Open
      </button>
    </article>
  )
}

function Card({
  icon,
  title,
  action,
  className,
  children,
}: {
  icon: ReactNode
  title: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className={cn('flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-panel p-4', className)}
    >
      <header className="flex items-center gap-2 px-2">
        {icon}
        <h2 className="flex-1 text-sm font-semibold text-fg">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

function CardEmpty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-6 text-center text-sm text-muted">{children}</p>
}

/** A statement on one line, its whitespace collapsed, for a row that has room for one. */
function oneLine(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim()
}

function firstWords(sql: string): string {
  const line = oneLine(sql)
  return line.length > 24 ? `${line.slice(0, 24)}…` : line || 'Query'
}

function ago(at: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(at).toLocaleDateString()
}
