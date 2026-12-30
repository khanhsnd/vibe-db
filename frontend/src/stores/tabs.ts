import { create, type StoreApi } from 'zustand'

import { namespaceLabel, NO_NAMESPACE, type Namespace } from '@/bridge/connections'

import type { AccountRef } from '@/bridge/accounts'
import type { SearchMode, SearchScope } from '@/bridge/search'
import type { SourceKind, SourceRef } from '@/bridge/schema'

import { useBucketViewsStore } from './bucketViews'
import { useClosedQueriesStore } from './closedQueries'
import { useConsoleStore } from './console'
import { useDiagramsStore } from './diagrams'
import { useDraftsStore } from './drafts'
import { useGridEditsStore } from './gridEdits'
import { useMetricsStore } from './metrics'
import { useQueriesStore } from './queries'
import { loadQueryTabs, saveQueryTabs } from './savedQueries'
import { useSearchesStore } from './searches'
import { useTableRowsStore } from './tableRows'
import { useTableViewsStore } from './tableViews'
import { guardUnsaved } from './unsaved'

export type TabKind =
  | 'query'
  | 'table'
  | 'bucket'
  | 'design'
  | 'source'
  | 'objects'
  | 'console'
  | 'compare'
  | 'find'
  | 'backups'
  | 'diagram'
  | 'log'
  | 'accounts'
  | 'monitor'
  | 'automation'

/** Which half of two tables a comparison is reading: their shapes, or their rows. */
export type CompareMode = 'structure' | 'data'

interface TabBase {
  id: string
  title: string
  /** A tab kept at the leading edge of the strip for work that should stay in reach. */
  pinned?: boolean
  profileId: string
  namespace: Namespace
}

export interface QueryTab extends TabBase {
  kind: 'query'
  sql: string
}

export interface TableTab extends TabBase {
  kind: 'table'
  table: string
}

/**
 * One bucket's objects — what a bucket in the sidebar opens. It is the **third** tab that names a
 * connection and no namespace, and here the reason is not that the thing belongs to the server: an
 * object store has no namespaces at all, so its `namespace` is empty and the strip draws none.
 *
 * Where the reader is *inside* the bucket is not on the tab. A prefix, a page, a search and what is
 * ticked all live in `stores/bucketViews.ts` — the arrangement a table tab's view has, and for the
 * same reason: they are what the reader did to this tab, not what identifies it.
 */
export interface BucketTab extends TabBase {
  kind: 'bucket'
  bucket: string
}

/**
 * A table's shape rather than its rows — what Design Table opens. An empty `table` is a table
 * being designed that does not exist yet, which is what New Table opens.
 */
export interface DesignTab extends TabBase {
  kind: 'design'
  table: string
}

/**
 * A view's or a routine's **definition** rather than its rows — what Design View and Design
 * Function open, and what New View opens on the engine's own skeleton.
 *
 * The whole `CREATE` statement is the buffer, so there is no name box beside it: a definition
 * addresses the object it declares, and a definition is *one* statement however many semicolons a
 * routine body holds. Nothing on this side ever reads that text.
 */
export interface SourceTab extends TabBase {
  kind: 'source'
  ref: SourceRef
  /**
   * Whether the object is being **declared** rather than altered. It is a fact of its own rather
   * than a blank name, because a new one is named before its tab opens — the skeleton has to carry
   * the name — and what it decides is whether a Save drops anything first.
   */
  creating: boolean
}

/**
 * Every table of a namespace with what the catalogue keeps about each — what the Tables folder
 * opens. It names no table of its own: the namespace is the whole of what it lists.
 */
export interface ObjectsTab extends TabBase {
  kind: 'objects'
}

/**
 * One statement at a time against a connection, with everything already sent kept above the
 * prompt — what Console opens. It holds no text of its own: what was typed has either been sent,
 * and is in the transcript, or is still in the prompt.
 */
export interface ConsoleTab extends TabBase {
  kind: 'console'
}

/**
 * Two tables read side by side — what Compare opens. The tab's own connection, namespace and
 * table are the **left** side, which is the side the reader reads down; `right` is what it is
 * being compared against and carries a connection of its own, because comparing a staging table
 * against the production one is the whole point and those are two servers.
 *
 * `mode` is state rather than identity: one pair is one tab, and asking for the other half of it
 * from the menu reveals that tab and switches it rather than opening a second.
 */
export interface CompareTab extends TabBase {
  kind: 'compare'
  table: string
  right: TableTarget
  mode: CompareMode
}

/**
 * Every table of a namespace searched for one piece of text — what Find in Schema opens. The tab
 * holds the **question** and `stores/searches` holds the answer, exactly as a query tab keeps its
 * SQL while its rows live elsewhere: the question is what the tab is.
 *
 * Its connection and namespace are where it searches, and its own pickers are what move them —
 * which is why they are the tab's rather than the view's, the tab strip drawing both.
 */
export interface FindTab extends TabBase {
  kind: 'find'
  text: string
  scope: SearchScope
  mode: SearchMode
  caseInsensitive: boolean
}

/**
 * Every backup kept for a namespace — what the Backups node opens. It is the one tab in the strip
 * whose rows are **files on this machine** rather than anything a server answered with, and it
 * holds no state of its own: the folder on disk is the state, and the list is re-read rather than
 * remembered, a backup taken from another window being one this one has to show.
 */
export interface BackupsTab extends TabBase {
  kind: 'backups'
}

/**
 * A namespace's tables drawn as boxes with the lines between them — what `Diagram` opens. It names
 * no table: the whole namespace is its subject, and which of its tables are on the canvas is the
 * reader's own and is kept in `stores/diagrams.ts` rather than on the tab.
 *
 * There is one per namespace for the reason there is one table list per namespace, and the picture
 * outlives both the tab and the window — see `features/diagram/persist.ts`.
 */
export interface DiagramTab extends TabBase {
  kind: 'diagram'
}

/**
 * Every statement the app has run since it started — what `☰ ▸ History Log` opens. It is the
 * one tab that belongs to no connection: what it shows is the *window's* doing, across all of them,
 * so its `profileId` and namespace are empty and the strip draws neither. There is one of it for
 * the same reason.
 */
export interface LogTab extends TabBase {
  kind: 'log'
}

/**
 * Who a **connection** knows, and what each of them may do — what the `Users` folder opens. It is
 * the one tab that names a connection and no namespace: an account belongs to the server rather
 * than to a database, so its `namespace` is empty and the strip draws none.
 *
 * `account` is which row of the list the editor below is open on, and is the tab's own state
 * rather than its identity: there is **one** of these per connection, and picking a second account
 * moves the editor rather than opening a second tab — the arrangement a comparison's `mode` has.
 *
 * `creating` is the tab given over to an account the server does not have yet. It is here rather
 * than in the view because the tree's `New User…` asks for it too, and `account` is left alone while
 * it is on so that a Cancel goes back to whoever was being read.
 */
export interface AccountsTab extends TabBase {
  kind: 'accounts'
  account: AccountRef | null
  creating: boolean
}

/**
 * Which quarter of a server monitor is being read: what it is doing, what it has already run
 * **slowly**, what it has counted, or what it was started with.
 */
export type MonitorPane = 'charts' | 'processes' | 'slow' | 'status' | 'variables'

/**
 * What a **connection's server** is doing, and what it was started with — what the `Server Monitor`
 * node opens. It is the second tab that names a connection and no namespace: a process belongs to the
 * server rather than to a database, so its `namespace` is empty and the strip draws none.
 *
 * `pane` and `every` are the tab's own state rather than its identity — the arrangement a
 * comparison's `mode` has. There is **one** of these per connection, so asking for the Status pane on
 * a monitor already open moves it rather than opening a second tab.
 *
 * `every` is how many seconds apart the pane re-reads itself, and `0` is off. It is on the tab rather
 * than in the view so that switching away and back does not silently stop a monitor the reader left
 * running.
 *
 * `database` is the one thing here that is *not* a server fact, and it belongs to the Slow Queries
 * pane alone: two engines keep the recording per database rather than per server — a MongoDB profile
 * is a collection of one, a PostgreSQL extension is installed into one — so that pane has to say
 * which. Empty is the connection's own database, which is what every other engine ignores.
 */
export interface MonitorTab extends TabBase {
  kind: 'monitor'
  pane: MonitorPane
  every: number
  database: string
}

/**
 * Every job this app runs on a clock — what `☰ ▸ Automation` opens. It is the **second** tab that
 * belongs to no connection: a job names the connection it dials, and the list holds jobs on all of
 * them, so its `profileId` and namespace are empty and the strip draws neither. There is one of it
 * for the same reason there is one History Log.
 *
 * It holds no state of its own: the jobs are in `stores/schedules.ts`, where they have to be, because
 * one fires whether or not this tab is open.
 */
export interface AutomationTab extends TabBase {
  kind: 'automation'
}

export type Tab =
  | BucketTab
  | QueryTab
  | TableTab
  | DesignTab
  | SourceTab
  | ObjectsTab
  | ConsoleTab
  | CompareTab
  | FindTab
  | BackupsTab
  | DiagramTab
  | LogTab
  | AccountsTab
  | MonitorTab
  | AutomationTab
export type NewTab =
  | Omit<BucketTab, 'id'>
  | Omit<QueryTab, 'id'>
  | Omit<TableTab, 'id'>
  | Omit<DesignTab, 'id'>
  | Omit<SourceTab, 'id'>
  | Omit<ObjectsTab, 'id'>
  | Omit<ConsoleTab, 'id'>
  | Omit<CompareTab, 'id'>
  | Omit<FindTab, 'id'>
  | Omit<BackupsTab, 'id'>
  | Omit<DiagramTab, 'id'>
  | Omit<LogTab, 'id'>
  | Omit<AccountsTab, 'id'>
  | Omit<MonitorTab, 'id'>
  | Omit<AutomationTab, 'id'>

/** What names a table wherever one is opened: which connection, which namespace, which table. */
export interface TableTarget {
  profileId: string
  namespace: Namespace
  table: string
}

/** What names a definition wherever one is opened: a table target, plus what kind of thing it is. */
export interface SourceTarget {
  profileId: string
  namespace: Namespace
  ref: SourceRef
  /** True for one being declared rather than altered. See `SourceTab.creating`. */
  creating?: boolean
}

/** The word each kind reads as, wherever one is named to a person. */
export const SOURCE_NOUN: Record<SourceKind, string> = {
  view: 'View',
  function: 'Function',
  procedure: 'Procedure',
  trigger: 'Trigger',
  materializedView: 'Materialized View',
  sequence: 'Sequence',
  event: 'Event',
}

/** How a definition reads in the strip: the object's name, then what kind of thing it is. */
export function sourceTitle(ref: SourceRef): string {
  return `${ref.name} · ${SOURCE_NOUN[ref.kind]}`
}

/** How a table reads on a tab that names two of them: `shop.users`, or `users` on its own. */
export function targetLabel(target: TableTarget): string {
  return target.namespace.database === ''
    ? target.table
    : `${namespaceLabel(target.namespace)}.${target.table}`
}

/** The arrow between a comparison's two sides, wherever one is drawn. */
export const COMPARE_ARROW = '⇄'

/**
 * How often a monitor re-reads itself when it opens, in seconds. Five is chosen so that a reader
 * watching a busy server sees it move without the pane asking a catalogue question every time they
 * blink — and the toolbar is where it is turned up, down or off.
 */
export const MONITOR_EVERY = 5

type QueryEdit = Partial<Pick<QueryTab, 'sql'>>
type MonitorEdit = Partial<Pick<MonitorTab, 'pane' | 'every' | 'database'>>
type FindEdit = Partial<Pick<FindTab, 'text' | 'scope' | 'mode' | 'caseInsensitive'>>

interface TabsState {
  tabs: Tab[]
  activeId: string | null
  open: (tab: NewTab) => string
  /** The rows of a table, or of a view, which reads the same way. */
  openTable: (target: TableTarget) => string
  /** A table's shape. An empty `table` designs one that does not exist yet. */
  openDesign: (target: TableTarget) => string
  /** A view's or a routine's definition, read from the server or — with `creating` — declared. */
  openSource: (target: SourceTarget) => string
  /** Every table of a namespace, with what the catalogue keeps about each. */
  openTables: (profileId: string, namespace: Namespace) => string
  /** Every backup kept for a namespace. */
  openBackups: (profileId: string, namespace: Namespace) => string
  /** One bucket's objects. A store has no namespaces, so a bucket is the whole of what names one. */
  openBucket: (profileId: string, bucket: string) => string
  /** A namespace's tables as boxes, with the foreign keys between them drawn as lines. */
  openDiagram: (profileId: string, namespace: Namespace) => string
  /**
   * Opens the accounts of a connection, on `account` if one was named. One tab per connection: a
   * second account is the same tab with its editor moved, which is why the reference is passed to
   * the open rather than being part of what identifies the tab.
   */
  openAccounts: (profileId: string, account?: AccountRef) => string
  /** Opens the accounts of a connection with the form for a new one filling the tab. */
  openNewAccount: (profileId: string) => string
  /** Moves the editor to another account, or off one entirely. Either way nothing is being made. */
  setAccount: (id: string, account: AccountRef | null) => void
  /** Gives the tab over to a new account, or back to the list. */
  setCreatingAccount: (id: string, creating: boolean) => void
  /**
   * Opens the server monitor of a connection, on the pane named. One tab per connection: a second
   * pane is the same tab with its own moved, which is why the pane is passed to the open rather than
   * being part of what identifies the tab.
   */
  openMonitor: (profileId: string, pane?: MonitorPane) => string
  /**
   * Switches the pane, how often it re-reads itself, or which database the Slow Queries pane is
   * about — the monitor's own toolbar.
   */
  editMonitor: (id: string, edit: MonitorEdit) => void
  /** A console on one connection. One per connection and namespace, like every other tab. */
  openConsole: (profileId: string, namespace: Namespace) => string
  /**
   * Two tables side by side. One pair is one tab, so asking for the other half of a comparison
   * already open reveals it and switches its mode rather than opening a second tab on one pair.
   */
  openCompare: (left: TableTarget, right: TableTarget, mode: CompareMode) => string
  /** Switches an open comparison between the two halves — its toolbar's own control. */
  setCompareMode: (id: string, mode: CompareMode) => void
  /** Every table of a namespace searched for one piece of text. */
  openFind: (profileId: string, namespace: Namespace) => string
  /** Every statement the app has run. One tab, belonging to no connection — see `LogTab`. */
  openLog: () => string
  /** Every job on the clock. One tab, belonging to no connection — see `AutomationTab`. */
  openAutomation: () => string
  close: (id: string) => void
  /**
   * Opens a query tab the reader closed, taking it out of the list of closed ones — the newest where
   * no place in the list is named, which is what `Ctrl`+`Shift`+`T` asks for. Nothing where the list
   * is empty.
   */
  reopenClosed: (at?: number) => void
  closeAll: () => void
  closeOthers: (id: string) => void
  closeLeft: (id: string) => void
  closeRight: (id: string) => void
  activate: (id: string) => void
  rename: (id: string, title: string) => void
  togglePin: (id: string) => void
  /** Duplicates a query tab under a reader-supplied name, leaving its original buffer untouched. */
  saveQueryAs: (id: string, title: string) => void
  /** Points a tab at another namespace, which is what the picker on its own strip does. */
  retarget: (id: string, namespace: Namespace) => void
  /**
   * Points a tab at another *connection* as well, which only Find in Schema's own pickers do: it
   * searches wherever the reader points it, and a namespace of one server names nothing on another.
   */
  repoint: (id: string, profileId: string, namespace: Namespace) => void
  editQuery: (id: string, edit: QueryEdit) => void
  editFind: (id: string, edit: FindEdit) => void
  designed: (id: string, table: string) => void
  /**
   * A definition tab whose Save has just declared its object now **edits** it, so pressing Save
   * again replaces it rather than declaring a second one and being refused for a name that is
   * taken. It is `designed`'s sibling; the object was named before the tab opened, so only which
   * of the two a Save is has changed.
   */
  declared: (id: string) => void
}

let seq = 0
const nextId = () => `tab-${++seq}`

// What a tab is *about*, for the one-tab-per-thing rule below. A definition is named by all three
// of its facts, because on PostgreSQL two functions of one name differ only in what they take —
// which is the same reason a drop carries the arguments.
// A definition is named by the whole of what identifies one and never by its name alone: two
// PostgreSQL functions may share a name and differ in their arguments, and two triggers may share
// one and differ in the table they fire on. Both are empty on every kind that has neither.
const subjectOf = (tab: Tab | NewTab) => {
  if (tab.kind === 'source') {
    return `${tab.ref.kind}:${tab.ref.name}(${tab.ref.arguments})@${tab.ref.table}`
  }
  if (tab.kind === 'bucket') return tab.bucket
  return 'table' in tab ? tab.table : ''
}

const sameTable = (one: TableTarget, other: TableTarget) =>
  one.profileId === other.profileId &&
  one.namespace.database === other.namespace.database &&
  one.namespace.schema === other.namespace.schema &&
  one.table === other.table

// One tab per thing it shows: opening a table twice reveals the tab already showing it, and its
// data tab, its designer and the list it sits in are different kinds of the same namespace. A
// comparison is named by *both* of its sides and not by its mode, which is state inside the tab.
const sameTarget = (tab: Tab, target: NewTab) =>
  tab.kind === target.kind &&
  tab.profileId === target.profileId &&
  tab.namespace.database === target.namespace.database &&
  tab.namespace.schema === target.namespace.schema &&
  subjectOf(tab) === subjectOf(target) &&
  (tab.kind !== 'compare' || sameTable(tab.right, (target as CompareTab).right))

// A query is never reused — two of them are two buffers — and neither is a table being designed
// that has no name yet, because two of those are two tables. An object being *declared* is the
// same case: it is not on the server for a second tab to be pointed at.
const reusable = (tab: NewTab) =>
  tab.kind !== 'query' &&
  !(tab.kind === 'design' && tab.table === '') &&
  !(tab.kind === 'source' && tab.creating)

// The strip the app closed on, given fresh ids from the same counter every other tab takes one from.
// A tab in front that was not a query is not one to be restored, so the first of them stands in:
// tabs in the strip with nothing drawn under them would read as a window that had failed to open.
const restored = loadQueryTabs()
const restoredTabs: Tab[] = restored.tabs.map((saved) => ({ ...saved, kind: 'query', id: nextId() }))

/** Closes tabs, asking first where one is holding changes nobody has written — see `unsaved.ts`. */
function closeTabs(set: StoreApi<TabsState>['setState'], ids: string[]): void {
  guardUnsaved(ids, 'close', () => dropTabs(set, ids))
}

/** Drops every per-tab cache before taking the matching tabs out of the strip. */
function dropTabs(set: StoreApi<TabsState>['setState'], ids: string[]): void {
  const closing = new Set(ids)
  if (closing.size === 0) return

  // A query tab is its buffer, so closing one keeps it where it can be opened again — see
  // `stores/closedQueries.ts`. Every other kind holds nothing of its own to lose.
  useClosedQueriesStore.getState().remember(
    useTabsStore
      .getState()
      .tabs.filter((tab): tab is QueryTab => tab.kind === 'query' && closing.has(tab.id))
      .map(({ id: _id, kind: _kind, ...saved }) => saved),
  )

  for (const id of closing) {
    useQueriesStore.getState().discard(id)
    useTableViewsStore.getState().discard(id)
    useTableRowsStore.getState().discard(id)
    useGridEditsStore.getState().discard(id)
    useConsoleStore.getState().discard(id)
    useSearchesStore.getState().discard(id)
    useDiagramsStore.getState().discard(id)
    useMetricsStore.getState().discard(id)
    useBucketViewsStore.getState().drop(id)
    useDraftsStore.getState().drop(id)
  }

  set((state) => {
    const activeIndex = state.tabs.findIndex((tab) => tab.id === state.activeId)
    const tabs = state.tabs.filter((tab) => !closing.has(tab.id))
    if (state.activeId === null || !closing.has(state.activeId)) return { tabs }

    // Keep the tab nearest to the one just closed, even where one bulk action removed every tab
    // between it and the next survivor.
    let neighbour: Tab | undefined
    for (let at = activeIndex + 1; at < state.tabs.length && !neighbour; at += 1) {
      const tab = state.tabs[at]
      if (tab && !closing.has(tab.id)) neighbour = tab
    }
    for (let at = activeIndex - 1; at >= 0 && !neighbour; at -= 1) {
      const tab = state.tabs[at]
      if (tab && !closing.has(tab.id)) neighbour = tab
    }
    return { tabs, activeId: neighbour?.id ?? null }
  })
}

export const useTabsStore = create<TabsState>((set, get) => ({
  tabs: restoredTabs,
  activeId: (restoredTabs[restored.active] ?? restoredTabs[0])?.id ?? null,

  open: (tab) => {
    if (reusable(tab)) {
      const existing = get().tabs.find((current) => sameTarget(current, tab))
      if (existing) {
        set({ activeId: existing.id })
        return existing.id
      }
    }

    const id = nextId()
    set((s) => ({ tabs: [...s.tabs, { ...tab, id }], activeId: id }))

    // A table tab is given its view here rather than by whatever opened it, so a tab cannot exist
    // without one. What the reader does to a table outlives the tab being looked away from — see
    // `stores/tableViews.ts` — and a tab being reused above keeps the view it already has.
    if (tab.kind === 'table') useTableViewsStore.getState().start(id)
    return id
  },

  openTable: ({ profileId, namespace, table }) =>
    get().open({ kind: 'table', title: table, profileId, namespace, table }),

  openDesign: ({ profileId, namespace, table }) =>
    get().open({
      kind: 'design',
      title: table === '' ? 'New Table' : `${table} · Design`,
      profileId,
      namespace,
      table,
    }),

  openSource: ({ profileId, namespace, ref, creating = false }) =>
    get().open({ kind: 'source', title: sourceTitle(ref), profileId, namespace, ref, creating }),

  // The namespace is not in the title: every tab in the strip draws the one it belongs to, and a
  // title that repeated it would say `hirec.public` twice on one tab.
  openTables: (profileId, namespace) =>
    get().open({ kind: 'objects', title: 'Tables', profileId, namespace }),

  openBackups: (profileId, namespace) =>
    get().open({ kind: 'backups', title: 'Backups', profileId, namespace }),

  openBucket: (profileId, bucket) =>
    get().open({ kind: 'bucket', title: bucket, profileId, namespace: NO_NAMESPACE, bucket }),

  openConsole: (profileId, namespace) =>
    get().open({ kind: 'console', title: 'Console', profileId, namespace }),

  openDiagram: (profileId, namespace) =>
    get().open({ kind: 'diagram', title: 'Diagram', profileId, namespace }),

  openAccounts: (profileId, account) => {
    const id = get().open({
      kind: 'accounts',
      title: 'Users',
      profileId,
      namespace: NO_NAMESPACE,
      account: account ?? null,
      creating: false,
    })
    // A connection already open is revealed rather than opened again, so the account the reader
    // just picked is the one the editor lands on — the arrangement openCompare has with its mode.
    if (account) get().setAccount(id, account)
    return id
  },

  openNewAccount: (profileId) => {
    const id = get().openAccounts(profileId)
    get().setCreatingAccount(id, true)
    return id
  },

  setAccount: (id, account) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === id && tab.kind === 'accounts' ? { ...tab, account, creating: false } : tab,
      ),
    })),

  setCreatingAccount: (id, creating) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === id && tab.kind === 'accounts' ? { ...tab, creating } : tab,
      ),
    })),

  // The pane a plain open lands on is the **charts**, which is the one that answers "is this server
  // all right" without the reader already knowing what to look for. The four lists beside it are
  // reached by name, from the same menu and from the toolbar.
  openMonitor: (profileId, pane = 'charts') => {
    const id = get().open({
      kind: 'monitor',
      title: 'Server Monitor',
      profileId,
      namespace: NO_NAMESPACE,
      pane,
      every: MONITOR_EVERY,
      database: '',
    })
    // A connection already open is revealed rather than opened again, so the pane the reader just
    // asked for is the one they land on — the arrangement openAccounts and openCompare have.
    get().editMonitor(id, { pane })
    return id
  },

  editMonitor: (id, edit) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === id && tab.kind === 'monitor' ? { ...tab, ...edit } : tab,
      ),
    })),

  openCompare: (left, right, mode) => {
    const id = get().open({
      kind: 'compare',
      title: `${left.table} ${COMPARE_ARROW} ${right.table}`,
      profileId: left.profileId,
      namespace: left.namespace,
      table: left.table,
      right,
      mode,
    })
    // A pair already open is revealed rather than opened again, so the mode the reader just asked
    // for is applied to the tab they were sent to — otherwise Compare ▸ Data Only on a comparison
    // already showing structure would look like it had done nothing.
    get().setCompareMode(id, mode)
    return id
  },

  setCompareMode: (id, mode) =>
    set((s) => ({
      tabs: s.tabs.map((tab) => (tab.id === id && tab.kind === 'compare' ? { ...tab, mode } : tab)),
    })),

  // One search tab per namespace, like every other tab that names one: asking for it again on the
  // same namespace reveals the search already open there, text and hits included.
  openFind: (profileId, namespace) =>
    get().open({
      kind: 'find',
      title: 'Find in Schema',
      profileId,
      namespace,
      text: '',
      scope: 'data',
      mode: 'contains',
      caseInsensitive: false,
    }),

  openLog: () =>
    get().open({ kind: 'log', title: 'History Log', profileId: '', namespace: NO_NAMESPACE }),

  openAutomation: () =>
    get().open({ kind: 'automation', title: 'Automation', profileId: '', namespace: NO_NAMESPACE }),

  close: (id) => {
    closeTabs(set, [id])
  },

  reopenClosed: (at = 0) => {
    const entry = useClosedQueriesStore.getState().take(at)
    if (entry === null) return
    const { closedAt: _closedAt, ...saved } = entry
    get().open({ ...saved, kind: 'query' })
  },

  closeAll: () => closeTabs(set, get().tabs.map((tab) => tab.id)),

  closeOthers: (id) => closeTabs(set, get().tabs.filter((tab) => tab.id !== id).map((tab) => tab.id)),

  closeLeft: (id) => {
    const at = get().tabs.findIndex((tab) => tab.id === id)
    if (at > 0) closeTabs(set, get().tabs.slice(0, at).map((tab) => tab.id))
  },

  closeRight: (id) => {
    const at = get().tabs.findIndex((tab) => tab.id === id)
    if (at !== -1) closeTabs(set, get().tabs.slice(at + 1).map((tab) => tab.id))
  },

  activate: (id) => set({ activeId: id }),

  rename: (id, title) => {
    const name = title.trim()
    if (name === '') return
    set((s) => ({ tabs: s.tabs.map((tab) => (tab.id === id ? { ...tab, title: name } : tab)) }))
  },

  togglePin: (id) =>
    set((s) => {
      const tab = s.tabs.find((one) => one.id === id)
      if (!tab) return s

      const pinned = !tab.pinned
      const tabs = s.tabs.map((one) => (one.id === id ? { ...one, pinned } : one))
      // Pinned tabs stay together at the left, while unpinning returns one to the end of that group.
      return { ...s, tabs: [...tabs.filter((one) => one.pinned), ...tabs.filter((one) => !one.pinned)] }
    }),

  saveQueryAs: (id, title) => {
    const source = get().tabs.find((tab): tab is QueryTab => tab.id === id && tab.kind === 'query')
    const name = title.trim()
    if (!source || name === '') return

    const next = { ...source, id: nextId(), title: name, pinned: false }
    set((s) => ({ tabs: [...s.tabs, next], activeId: next.id }))
  },

  retarget: (id, namespace) =>
    set((s) => ({ tabs: s.tabs.map((tab) => (tab.id === id ? { ...tab, namespace } : tab)) })),

  repoint: (id, profileId, namespace) =>
    set((s) => ({
      tabs: s.tabs.map((tab) => (tab.id === id ? { ...tab, profileId, namespace } : tab)),
    })),

  // A design tab whose Save has just created its table is no longer designing a new one: it now
  // designs that table, and pressing Save again alters it rather than creating it twice.
  designed: (id, table) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === id && tab.kind === 'design'
          ? { ...tab, table, title: `${table} · Design` }
          : tab,
      ),
    })),

  declared: (id) =>
    set((s) => ({
      tabs: s.tabs.map((tab) =>
        tab.id === id && tab.kind === 'source' ? { ...tab, creating: false } : tab,
      ),
    })),

  editQuery: (id, edit) =>
    set((s) => ({
      tabs: s.tabs.map((tab) => (tab.id === id && tab.kind === 'query' ? { ...tab, ...edit } : tab)),
    })),

  editFind: (id, edit) =>
    set((s) => ({
      tabs: s.tabs.map((tab) => (tab.id === id && tab.kind === 'find' ? { ...tab, ...edit } : tab)),
    })),
}))

// Every change to the strip is written down — one place rather than a call in each of the actions
// above, so a kind of edit added later cannot be the one that forgets. See `stores/savedQueries.ts`.
useTabsStore.subscribe((state) => {
  const queries = state.tabs.filter((tab): tab is QueryTab => tab.kind === 'query')

  saveQueryTabs({
    tabs: queries.map(({ id: _id, kind: _kind, ...saved }) => saved),
    active: queries.findIndex((tab) => tab.id === state.activeId),
  })
})
