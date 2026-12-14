import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, FileClock, History, Trash2, X } from 'lucide-react'

import { namespaceLabel, namespaceOf, type Namespace, type Profile } from '@/bridge/connections'
import { queryHistory, type HistoryEntry } from '@/bridge/history'
import { EngineIcon } from '@/features/connections/EngineIcon'
import { cn } from '@/lib/cn'
import { useClosedQueriesStore } from '@/stores/closedQueries'
import { useConnectionsStore } from '@/stores/connections'
import { useQueriesStore } from '@/stores/queries'
import { useSettingsStore } from '@/stores/settings'
import { useTabsStore } from '@/stores/tabs'

/** How many statements that ran the section lists: the newest, the rest being the History pane's. */
const RAN_SHOWN = 50

const NO_HISTORY: HistoryEntry[] = []

/** Statements that ran settle into `history.json` a moment after the rows land; the re-read waits. */
const REREAD_DELAY_MS = 300

/**
 * The sidebar's **History** section: the query tabs the reader closed, which nothing else in the app
 * holds, and the statements that ran, which are `history.json` read again — see
 * docs/features/closed-tabs.md. A press on a row opens it in a query tab and runs nothing, a
 * statement in an editor being the reader's to send.
 */
export function SidebarHistory() {
  const profiles = useConnectionsStore((s) => s.profiles)
  const closed = useClosedQueriesStore((s) => s.closed)
  const forget = useClosedQueriesStore((s) => s.forget)
  const clearClosed = useClosedQueriesStore((s) => s.clear)
  const reopenClosed = useTabsStore((s) => s.reopenClosed)
  const openTab = useTabsStore((s) => s.open)

  const [closedOpen, setClosedOpen] = useState(true)
  const [ranOpen, setRanOpen] = useState(true)
  const ran = useRanStatements()

  const profileOf = useCallback(
    (id: string): Profile | undefined => profiles.find((profile) => profile.id === id),
    [profiles],
  )

  const openStatement = (entry: HistoryEntry) =>
    openTab({
      kind: 'query',
      title: firstWords(entry.sql),
      profileId: entry.profileId,
      namespace: namespaceOf(entry.database, entry.schema),
      sql: entry.sql,
      rowLimit: useSettingsStore.getState().settings.queryRows,
    })

  return (
    <div className="min-h-0 flex-1 overflow-auto py-0.5">
      <Group
        open={closedOpen}
        onToggle={() => setClosedOpen(!closedOpen)}
        icon={<FileClock size={13} className="text-kind-view" />}
        label="Closed tabs"
        count={closed.size}
        action={
          closed.size > 0 ? (
            <RowAction label="Forget every closed tab" onPress={clearClosed}>
              <Trash2 size={12} />
            </RowAction>
          ) : null
        }
      >
        {closed.size === 0 ? (
          <Hint>A query tab you close is kept here. Ctrl+Shift+T opens the last one again.</Hint>
        ) : (
          closed.entries.map((entry, at) => {
            const profile = profileOf(entry.profileId)
            return (
              <Row
                key={`${entry.closedAt}-${at}`}
                engine={profile?.engine ?? ''}
                sql={entry.sql}
                when={entry.closedAt}
                title={describe(entry.title, profile, entry.namespace, entry.sql, `Closed ${stamp(entry.closedAt)}`)}
                onOpen={() => reopenClosed(at)}
                action={
                  <RowAction label="Forget this tab" onPress={() => forget(at)}>
                    <X size={12} />
                  </RowAction>
                }
              />
            )
          })
        )}
      </Group>

      <Group
        open={ranOpen}
        onToggle={() => setRanOpen(!ranOpen)}
        icon={<History size={13} className="text-accent" />}
        label="Ran"
        count={ran.length}
      >
        {ran.length === 0 ? (
          <Hint>Statements you run appear here.</Hint>
        ) : (
          byDay(ran).map(([day, entries]) => (
            <div key={day}>
              <div className="pt-1 pl-7 text-2xs text-muted">{day}</div>
              {entries.map((entry, at) => {
                const profile = profileOf(entry.profileId)
                const where = namespaceOf(entry.database, entry.schema)
                return (
                  <Row
                    key={`${entry.ranAt}-${at}`}
                    engine={profile?.engine ?? ''}
                    sql={entry.sql}
                    when={entry.ranAt}
                    failed={entry.error !== ''}
                    title={describe(null, profile, where, entry.error || entry.sql, `Ran ${stamp(entry.ranAt)}`)}
                    onOpen={() => openStatement(entry)}
                  />
                )
              })}
            </div>
          ))
        )}
      </Group>
    </div>
  )
}

/**
 * The newest statements in `history.json`, read when the section is drawn and again whenever a run
 * anywhere in the window finishes — the section is on screen while the reader works, so a list read
 * once would fall behind the first Execute.
 */
function useRanStatements(): HistoryEntry[] {
  const [entries, setEntries] = useState<HistoryEntry[]>(NO_HISTORY)

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined

    const read = () => {
      queryHistory
        .list()
        .then((list) => {
          if (live) setEntries([...(list ?? NO_HISTORY)].sort((a, b) => b.ranAt - a.ranAt).slice(0, RAN_SHOWN))
        })
        // A failed read leaves the list as it was: the section is a view of a file, not the file.
        .catch(() => undefined)
    }
    read()

    const unsubscribe = useQueriesStore.subscribe((now, before) => {
      const settled = Object.entries(before.runs).some(([id, run]) => run.running && !now.runs[id]?.running)
      if (!settled) return
      clearTimeout(timer)
      timer = setTimeout(read, REREAD_DELAY_MS)
    })

    return () => {
      live = false
      clearTimeout(timer)
      unsubscribe()
    }
  }, [])

  return entries
}

function Group({
  open,
  onToggle,
  icon,
  label,
  count,
  action,
  children,
}: {
  open: boolean
  onToggle: () => void
  icon: ReactNode
  label: string
  count: number
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="group flex h-6 items-center pr-1 hover:bg-hover">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 pl-1.5 text-left"
        >
          {open ? <ChevronDown size={13} className="shrink-0 text-faint" /> : <ChevronRight size={13} className="shrink-0 text-faint" />}
          {icon}
          <span className="truncate text-sm text-fg">{label}</span>
          <span className="text-xs text-muted tabular-nums">{count}</span>
        </button>
        {action}
      </div>
      {open ? children : null}
    </div>
  )
}

function Row({
  engine,
  sql,
  when,
  failed,
  title,
  onOpen,
  action,
}: {
  engine: string
  sql: string
  when: number
  /** A ran statement's outcome; a closed tab has none, never having been sent anywhere. */
  failed?: boolean
  title: string
  onOpen: () => void
  action?: ReactNode
}) {
  return (
    <div className="group flex h-6 items-center pr-1 hover:bg-hover">
      <button
        type="button"
        title={title}
        onClick={onOpen}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 pl-7 text-left"
      >
        {failed === undefined ? null : (
          <span
            role="img"
            aria-label={failed ? 'Failed' : 'Ran'}
            className={cn('h-1.5 w-1.5 shrink-0 rounded-full', failed ? 'bg-danger' : 'bg-success')}
          />
        )}
        <EngineIcon engine={engine} className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg">{oneLine(sql)}</span>
        <span className="shrink-0 text-2xs text-muted tabular-nums group-hover:hidden">{ago(when)}</span>
      </button>
      {action}
    </div>
  )
}

/** A small button at the end of a row, drawn only under the pointer or with focus inside the row. */
function RowAction({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onPress}
      className="hidden h-5 w-5 shrink-0 place-items-center rounded text-muted group-focus-within:grid group-hover:grid hover:bg-active hover:text-fg"
    >
      {children}
    </button>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="py-1 pr-2 pl-7 text-xs text-muted">{children}</p>
}

/** The tooltip: what a row is, where it would run, and the statement whole. */
function describe(
  title: string | null,
  profile: Profile | undefined,
  namespace: Namespace,
  text: string,
  when: string,
): string {
  const where = [profile?.name ?? 'A connection that no longer exists', namespaceLabel(namespace)]
    .filter((part) => part !== '')
    .join(' › ')
  return [title, where, when, '', text].filter((line) => line !== null).join('\n')
}

/** Today, Yesterday, then each earlier day by its date — newest first, as the list already is. */
function byDay(entries: HistoryEntry[]): [string, HistoryEntry[]][] {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const startOfToday = today.getTime()
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000

  const days = new Map<string, HistoryEntry[]>()
  for (const entry of entries) {
    const day =
      entry.ranAt >= startOfToday
        ? 'Today'
        : entry.ranAt >= startOfYesterday
          ? 'Yesterday'
          : new Date(entry.ranAt).toLocaleDateString()
    days.set(day, [...(days.get(day) ?? []), entry])
  }
  return [...days]
}

const oneLine = (sql: string) => sql.replace(/\s+/g, ' ').trim()

function firstWords(sql: string): string {
  const line = oneLine(sql)
  return line.length > 24 ? `${line.slice(0, 24)}…` : line || 'Query'
}

function stamp(at: number): string {
  return new Date(at).toLocaleString()
}

function ago(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60000)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}
