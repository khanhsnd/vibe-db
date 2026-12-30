import { create, type StateCreator } from 'zustand'

import { accountKey, listAccounts, type AccountList } from '@/bridge/accounts'
import { backups as backupFiles, type Backup } from '@/bridge/backup'
import { type AppError, toAppError } from '@/bridge/errors'
import {
  connections,
  engineInfo,
  engineWords,
  namespaceOf,
  toProfileInput,
  NO_NAMESPACE,
  type EngineInfo,
  type Namespace,
  type Objects,
  type Profile,
  type ProfileInput,
  type Session,
  type TableSchema,
} from '@/bridge/connections'
import { objectDump, type DumpRequest } from '@/bridge/export'
import { schema, type TableStructure } from '@/bridge/schema'
import {
  filterDatabases,
  loadDatabaseFilters,
  saveDatabaseFilters,
} from '@/features/connections/databaseFilter'
import type { ConnectionStatus, NodeKind, TreeNode } from '@/features/connections/tree'
import { useRecentConnectionsStore } from '@/stores/recentConnections'
import { useTransactionsStore } from '@/stores/transactions'

export const connectionNodeId = (profileId: string) => `conn:${profileId}`
export const databaseNodeId = (profileId: string, database: string) => `db:${profileId}:${database}`
export const schemaNodeId = (profileId: string, ns: Namespace) =>
  `schema:${namespaceKey(profileId, ns)}`
export const folderNodeId = (kind: NodeKind, profileId: string, ns: Namespace) =>
  `${kind}:${namespaceKey(profileId, ns)}`
export const tableNodeId = (profileId: string, ns: Namespace, table: string) =>
  `table:${namespaceKey(profileId, ns)}:${table}`

export const databaseKey = (profileId: string, database: string) => `${profileId}:${database}`
export const namespaceKey = (profileId: string, ns: Namespace) =>
  `${profileId}:${ns.database}:${ns.schema}`
export const tableKey = (profileId: string, ns: Namespace, table: string) =>
  `${namespaceKey(profileId, ns)}:${table}`

interface ConnectionsState {
  profiles: Profile[]
  sessions: Record<string, Session>
  statuses: Record<string, ConnectionStatus>
  databases: Record<string, string[]>
  /** Keyed by connection and database: the level below a database, empty for MySQL. */
  schemas: Record<string, string[]>
  /** Both keyed by connection and namespace, since a table name only means something there. */
  objects: Record<string, Objects>
  tableSchemas: Record<string, TableSchema[]>
  /** When each of them was read, which is what says whether one may still be believed. */
  tableSchemasAt: Record<string, number>
  /** Keyed by connection, namespace and table: the fields, indexes and keys of one table. */
  structures: Record<string, TableStructure>
  /**
   * The backups kept for a namespace, keyed like its objects are. They are files on this machine
   * rather than anything a catalogue answered with, and they live here anyway because **the tree
   * draws them**: the Backups folder opens onto the names, and a second copy of the folder held
   * somewhere else would be two lists to keep in step.
   */
  backups: Record<string, Backup[]>
  /**
   * The accounts a **connection** knows, keyed by connection alone: a user is the server's and
   * belongs to no namespace, which is why this is the one list here not keyed by one. It lives
   * beside the others for the same reason the backups do — the tree draws it.
   */
  accounts: Record<string, AccountList>
  activeNamespace: Record<string, Namespace>
  /**
   * Which databases each connection draws, keyed by connection: the part of a big server a reader
   * works on. It outlives the app rather than the session — see `databaseFilter.ts`.
   */
  databaseFilters: Record<string, string>
  expanded: ReadonlySet<string>
  loading: boolean
  error: AppError | null
  /** Why a connection whose status is `lost` was found lost, keyed by connection. */
  lostWhy: Record<string, string>

  loadProfiles: () => Promise<void>
  saveProfile: (input: ProfileInput) => Promise<Profile>
  /** Changes the local label of one connection without reopening its full settings form. */
  renameProfile: (profileId: string, name: string) => Promise<void>
  /** Marks a connection with a colour, or clears it. Nothing else about the profile changes. */
  setColour: (profileId: string, colour: string) => Promise<void>
  deleteProfile: (profileId: string) => Promise<void>
  /**
   * Dials a stored profile. `remember` keeps a password typed into the prompt once it has
   * connected, so the next start — and an AI agent, which has nobody to prompt — finds it.
   */
  connect: (profileId: string, password: string, remember?: boolean) => Promise<void>
  disconnect: (profileId: string) => Promise<void>
  /**
   * Asks the server of an open connection whether it still answers, and says so in its status:
   * `lost` when it does not, `connected` again once it does. A connection with no session, or one
   * still dialling, is left alone.
   */
  checkLive: (profileId: string) => Promise<void>
  selectNamespace: (profileId: string, ns: Namespace) => void
  /**
   * Narrows what a connection's branch draws to the databases whose name holds `pattern`, or draws
   * every one of them again where nothing was typed. It narrows the **tree** and nothing else: the
   * list itself is untouched, so a namespace picker, a restore and a dump still offer the whole of it.
   */
  setDatabaseFilter: (profileId: string, pattern: string) => void
  loadSchemas: (profileId: string, database: string) => Promise<void>
  /**
   * Opens the way down to the one namespace a connection has, as far as its `Tables` folder and no
   * further: a single database, or a database holding a single schema, is a level with nothing to
   * choose between, and a caret that has to be pressed anyway is a press that says nothing.
   */
  revealLoneDatabase: (profileId: string) => Promise<void>
  /**
   * The same for a database the reader has just opened: when its schemas are read for the first
   * time and there is exactly one, that schema and its `Tables` folder open with it.
   */
  revealLoneSchema: (profileId: string, database: string) => Promise<void>
  loadObjects: (profileId: string, ns: Namespace) => Promise<void>
  loadTableSchemas: (profileId: string, ns: Namespace) => Promise<void>
  /**
   * Re-reads what an editor completes from where it is older than `within` milliseconds, and does
   * nothing for a namespace no editor has asked about.
   */
  freshenTableSchemas: (profileId: string, ns: Namespace, within: number) => Promise<void>
  loadStructure: (profileId: string, ns: Namespace, table: string) => Promise<void>
  /** Re-reads a table's shape whether or not it is already cached, which Refresh needs. */
  refreshStructure: (profileId: string, ns: Namespace, table: string) => Promise<void>
  loadBackups: (profileId: string, ns: Namespace) => Promise<void>
  /** Reads who a connection knows, once, when its `Users` folder is first opened. */
  loadAccounts: (profileId: string) => Promise<void>
  /** Re-reads it whether or not it is already cached, which Refresh and an applied change need. */
  refreshAccounts: (profileId: string) => Promise<void>
  /**
   * Re-reads a namespace and **everything already read beneath it**: its object lists, the shape of
   * each table somebody opened, and what completion offers. A Refresh is asked for because something
   * outside this app moved — a migration — and nothing here can know which level it moved at.
   */
  refreshObjects: (profileId: string, ns: Namespace) => Promise<void>
  /** Re-reads a namespace's backup folder whether or not it is already cached. */
  refreshBackups: (profileId: string, ns: Namespace) => Promise<void>
  /**
   * Runs one change to the backup folder — a backup taken, deleted, copied or renamed — and
   * re-reads it. It is `changeSchema`'s sibling and throws for the same reason: what asked is a
   * dialog, and a rejection belongs in the dialog rather than in the status bar.
   */
  changeBackups: (profileId: string, ns: Namespace, change: ChangeSchema) => Promise<void>
  /** Re-reads a database's schema list, and every schema of it already opened. */
  refreshSchemas: (profileId: string, database: string) => Promise<void>
  /**
   * Re-reads the database list and every level already opened under it, and forgets everything
   * under a database it no longer carries. What nobody has opened is still not read.
   */
  refreshDatabases: (profileId: string) => Promise<void>
  /**
   * Runs one schema change and re-reads whatever it invalidated. The change itself is the
   * caller's — a bridge call bound to a session — so the store owns the caches and nothing else.
   */
  changeSchema: (profileId: string, target: SchemaTarget, change: ChangeSchema) => Promise<void>
  /**
   * The same for a change to the database list itself, which invalidates a level higher up than
   * any namespace: creating or dropping a database.
   */
  changeDatabases: (profileId: string, change: ChangeSchema) => Promise<void>
  /**
   * Writes a dump of a table, or of every table a namespace holds, to a file the reader picks in
   * the host's own save dialog. It changes nothing on the server, so there is no cache to
   * invalidate — and no dialog waiting on the answer, which is why a failure is parked in `error`
   * the way a read's is rather than thrown the way `changeSchema` throws one.
   */
  dump: (profileId: string, request: DumpRequest) => Promise<void>
  /**
   * Shows a namespace's backup folder in the host's own file manager. It is a dump's sibling here
   * for the same reason: nothing on the server changes, and nothing is waiting on the answer — so
   * a failure is parked in `error` rather than thrown at a dialog that is not there.
   */
  openBackupFolder: (profileId: string, namespace: Namespace) => Promise<void>
  toggleNode: (nodeId: string) => void
  /**
   * Puts a failure in the bar. It is what an action raised from a *menu* has instead of a dialog:
   * nothing is waiting on the answer, so there is nowhere else for the reader to be told.
   */
  reportError: (thrown: unknown) => void
  clearError: () => void
}

/** What a schema change needs from the store: the session it runs on. */
export type ChangeSchema = (sessionId: string) => Promise<void>

/**
 * What a schema change touched. `namespace` is the one whose table list is now stale, and
 * `table` the one whose shape is — a table the change dropped or renamed away names none, and
 * is forgotten because the fresh list no longer carries it.
 */
export interface SchemaTarget {
  namespace: Namespace
  table?: string
}

type SetState = Parameters<StateCreator<ConnectionsState>>[0]
type GetState = Parameters<StateCreator<ConnectionsState>>[1]

/**
 * Opens a namespace and its `Tables` folder — that folder alone, the others staying the reader's to
 * open — and reads the objects the folder's badge and rows are drawn from.
 */
function revealTables(
  set: SetState,
  get: GetState,
  profileId: string,
  namespaceNodeId: string,
  ns: Namespace,
) {
  set((s) => ({
    expanded: new Set(s.expanded).add(namespaceNodeId).add(folderNodeId('tables', profileId, ns)),
  }))
  void get().loadObjects(profileId, ns)
}

/** Whether anything under a namespace has been read, and so whether a Refresh above it owes it a read. */
function isOpened(state: ConnectionsState, profileId: string, ns: Namespace): boolean {
  const key = namespaceKey(profileId, ns)
  return (
    state.objects[key] !== undefined ||
    state.tableSchemas[key] !== undefined ||
    Object.keys(state.structures).some((held) => held.startsWith(`${key}:`))
  )
}

/**
 * Reads the object lists of one namespace, and what completion offers from it where an editor has
 * asked, then forgets the shape of every table the fresh list no longer carries. Answers whether the
 * read landed; a failure is in the bar and leaves what was held alone.
 *
 * Completion is re-read in place rather than dropped, because an editor already on the screen asks
 * for it once and would be left offering nothing.
 */
async function readNamespace(
  set: SetState,
  get: GetState,
  profileId: string,
  ns: Namespace,
): Promise<boolean> {
  const session = get().sessions[profileId]
  if (!session) return false

  const key = namespaceKey(profileId, ns)
  try {
    const [objects, tables] = await Promise.all([
      connections.loadObjects(session.id, ns),
      get().tableSchemas[key] ? connections.loadTableSchemas(session.id, ns) : undefined,
    ])

    set((s) => {
      const listed = new Set(
        // Go spells an empty list as `null` where an adapter has nothing to put in one.
        [objects.tables, objects.views, objects.materializedViews].flatMap((names) => names ?? []).map((name) =>
          tableKey(profileId, ns, name),
        ),
      )
      return {
        objects: { ...s.objects, [key]: objects },
        tableSchemas: tables ? { ...s.tableSchemas, [key]: tables } : s.tableSchemas,
        tableSchemasAt: tables ? { ...s.tableSchemasAt, [key]: Date.now() } : s.tableSchemasAt,
        structures: Object.fromEntries(
          Object.entries(s.structures).filter(
            ([held]) => !held.startsWith(`${key}:`) || listed.has(held),
          ),
        ),
      }
    })
    return true
  } catch (thrown) {
    set({ error: toAppError(thrown) })
    return false
  }
}

/** Reads the database list alone, forgets what is under one that has gone, and answers the names. */
async function readDatabases(set: SetState, get: GetState, profileId: string): Promise<string[]> {
  const session = get().sessions[profileId]
  if (!session) return []

  try {
    const names = await connections.listDatabases(session.id)
    set((s) => {
      // Every cache below a database is keyed `profileId:database:…`, so a database the fresh
      // list no longer carries takes its schemas, tables and shapes with it.
      const listed = new Set(names.map((database) => databaseKey(profileId, database)))
      const held = (key: string) =>
        !key.startsWith(`${profileId}:`) || listed.has(key.split(':').slice(0, 2).join(':'))
      const keep = <T,>(source: Record<string, T>) =>
        Object.fromEntries(Object.entries(source).filter(([key]) => held(key)))

      return {
        databases: { ...s.databases, [profileId]: names },
        schemas: keep(s.schemas),
        objects: keep(s.objects),
        tableSchemas: keep(s.tableSchemas),
        structures: keep(s.structures),
      }
    })
    return names
  } catch (thrown) {
    set({ error: toAppError(thrown) })
    return []
  }
}

export const useConnectionsStore = create<ConnectionsState>((set, get) => ({
  profiles: [],
  sessions: {},
  statuses: {},
  databases: {},
  schemas: {},
  objects: {},
  backups: {},
  accounts: {},
  tableSchemas: {},
  tableSchemasAt: {},
  structures: {},
  activeNamespace: {},
  databaseFilters: loadDatabaseFilters(),
  expanded: new Set<string>(),
  loading: true,
  error: null,
  lostWhy: {},

  loadProfiles: async () => {
    set({ loading: true })
    try {
      const profiles = await connections.listProfiles()
      set({ profiles, loading: false, error: null })
    } catch (thrown) {
      set({ loading: false, error: toAppError(thrown) })
    }
  },

  saveProfile: async (input) => {
    const saved = await connections.saveProfile(input)
    await get().loadProfiles()
    return saved
  },

  renameProfile: async (profileId, name) => {
    const profile = get().profiles.find((one) => one.id === profileId)
    if (!profile) return

    await get().saveProfile({ ...toProfileInput(profile), name })
  },

  // A blank password in a saved profile keeps the stored one, so re-saving the profile it was
  // read from is the whole of what marking one costs — see ConnectionAPI.SaveProfile.
  setColour: async (profileId, colour) => {
    const profile = get().profiles.find((one) => one.id === profileId)
    if (!profile) return

    await get().saveProfile({ ...toProfileInput(profile), colour })
  },

  deleteProfile: async (profileId) => {
    if (get().sessions[profileId]) await get().disconnect(profileId)
    await connections.deleteProfile(profileId)
    // A connection that is gone takes its narrowing with it, or a connection saved later under the
    // same id would open already filtered by a pattern nobody typed for it.
    get().setDatabaseFilter(profileId, '')
    await get().loadProfiles()
  },

  connect: async (profileId, password, remember = false) => {
    set((s) => ({
      statuses: { ...s.statuses, [profileId]: 'connecting' },
      error: null,
    }))

    try {
      const session = await connections.connect(profileId, password)
      // Kept only once the server has taken it: a mistyped password is not one worth saving.
      if (remember && password !== '') {
        try {
          const kept = await connections.rememberPassword(profileId, password)
          set((s) => ({ profiles: s.profiles.map((p) => (p.id === profileId ? kept : p)) }))
        } catch {
          // The connection is open either way; failing to keep the password costs only a prompt
          // next time, which is no reason to fail a connect that worked.
        }
      }
      const names = await connections.listDatabases(session.id)

      set((s) => ({
        sessions: { ...s.sessions, [profileId]: session },
        statuses: { ...s.statuses, [profileId]: 'connected' },
        databases: { ...s.databases, [profileId]: names },
        expanded: new Set(s.expanded).add(connectionNodeId(profileId)),
      }))
      // What the start page lists first. A connection the server refused is not one worth offering.
      useRecentConnectionsStore.getState().touch(profileId)
      void get().revealLoneDatabase(profileId)
    } catch (thrown) {
      set((s) => ({
        statuses: { ...s.statuses, [profileId]: 'error' },
        error: toAppError(thrown),
      }))
      throw thrown
    }
  },

  disconnect: async (profileId) => {
    const session = get().sessions[profileId]
    if (!session) return

    try {
      await connections.disconnect(session.id)
    } finally {
      // The connection is gone and so is whatever transaction it was holding — the Go side rolled
      // it back on the way out. Forgetting it here is what stops a session id reused later from
      // opening with a button that claims one is open.
      useTransactionsStore.getState().forget(session.id)

      set((s) => {
        const sessions = { ...s.sessions }
        const databases = { ...s.databases }
        const activeNamespace = { ...s.activeNamespace }
        delete sessions[profileId]
        delete databases[profileId]
        delete activeNamespace[profileId]

        const own = (key: string) => !key.startsWith(`${profileId}:`)
        const drop = <T>(source: Record<string, T>) =>
          Object.fromEntries(Object.entries(source).filter(([key]) => own(key)))

        const expanded = new Set(s.expanded)
        expanded.delete(connectionNodeId(profileId))

        return {
          sessions,
          databases,
          activeNamespace,
          expanded,
          schemas: drop(s.schemas),
          objects: drop(s.objects),
          backups: drop(s.backups),
          accounts: without(s.accounts, profileId),
          tableSchemas: drop(s.tableSchemas),
          structures: drop(s.structures),
          statuses: { ...s.statuses, [profileId]: 'idle' },
          lostWhy: without(s.lostWhy, profileId),
        }
      })
    }
  },

  checkLive: async (profileId) => {
    const session = get().sessions[profileId]
    if (!session) return

    let why: string | null = null
    try {
      await connections.ping(session.id)
    } catch (thrown) {
      why = toAppError(thrown).message
    }

    set((s) => {
      // The session may have been closed, or replaced by a new dial, while the ping was out: an
      // answer about a session nobody holds any more says nothing about the one held now.
      if (s.sessions[profileId]?.id !== session.id) return {}
      const was = s.statuses[profileId]
      if (was !== 'connected' && was !== 'lost') return {}

      const status = why === null ? 'connected' : 'lost'
      if (status === was && (why ?? '') === (s.lostWhy[profileId] ?? '')) return {}
      return {
        statuses: { ...s.statuses, [profileId]: status },
        lostWhy: why === null ? without(s.lostWhy, profileId) : { ...s.lostWhy, [profileId]: why },
      }
    })
  },

  // Names the active namespace and nothing else. Expanding is `toggleNode`'s alone, or the two
  // fight: the tree's caret both selects and toggles, and an expand hidden in here would undo it.
  selectNamespace: (profileId, ns) =>
    set((s) => ({ activeNamespace: { ...s.activeNamespace, [profileId]: ns } })),

  setDatabaseFilter: (profileId, pattern) =>
    set((s) => {
      const databaseFilters = { ...s.databaseFilters }
      // An emptied box is a connection with no filter, not one filtered by nothing: a stored empty
      // pattern would read as a narrowing in the entry and light the funnel for ever.
      if (pattern.trim() === '') delete databaseFilters[profileId]
      else databaseFilters[profileId] = pattern

      saveDatabaseFilters(databaseFilters)
      return { databaseFilters }
    }),

  loadSchemas: async (profileId, database) => {
    const { sessions, schemas } = get()
    const session = sessions[profileId]
    const key = databaseKey(profileId, database)
    if (!session || schemas[key]) return

    try {
      const names = await connections.listSchemas(session.id, database)
      set((s) => ({ schemas: { ...s.schemas, [key]: names } }))
    } catch (thrown) {
      set({ error: toAppError(thrown) })
    }
  },

  revealLoneDatabase: async (profileId) => {
    const { profiles, databases, databaseFilters } = get()
    const profile = profiles.find((one) => one.id === profileId)
    if (!profile) return

    // What the tree *draws*, not what the server holds: a filter narrowed to one database is a
    // connection with one database as far as the reader is concerned.
    const shown = filterDatabases(databases[profileId] ?? [], databaseFilters[profileId] ?? '')
    const database = shown[0]
    if (shown.length !== 1 || database === undefined) return

    if (!engineInfo(profile.engine).hasSchemas) {
      revealTables(set, get, profileId, databaseNodeId(profileId, database), namespaceOf(database))
      return
    }

    set((s) => ({ expanded: new Set(s.expanded).add(databaseNodeId(profileId, database)) }))
    await get().revealLoneSchema(profileId, database)
  },

  revealLoneSchema: async (profileId, database) => {
    // Only the read that *first* lists the schemas opens one: a reader who shut the schema and then
    // reopened its database has said which way they want it, and the tree does not argue.
    if (get().schemas[databaseKey(profileId, database)]) return
    await get().loadSchemas(profileId, database)

    const state = get()
    const names = state.schemas[databaseKey(profileId, database)] ?? []
    const schema = names[0]
    if (names.length !== 1 || schema === undefined) return
    if (!state.expanded.has(databaseNodeId(profileId, database))) return

    const ns = namespaceOf(database, schema)
    revealTables(set, get, profileId, schemaNodeId(profileId, ns), ns)
  },

  loadObjects: async (profileId, ns) => {
    if (get().objects[namespaceKey(profileId, ns)]) return
    await get().refreshObjects(profileId, ns)
  },

  loadBackups: async (profileId, ns) => {
    if (get().backups[namespaceKey(profileId, ns)]) return
    await get().refreshBackups(profileId, ns)
  },

  loadAccounts: async (profileId) => {
    if (get().accounts[profileId]) return
    await get().refreshAccounts(profileId)
  },

  refreshAccounts: async (profileId) => {
    const session = get().sessions[profileId]
    if (!session) return

    // A list that could not be read is recorded as **empty, with the reason in the bar** rather
    // than left unset, exactly as a backup folder is: unset is what "nobody has looked yet" means
    // here, and a folder still waiting on a read that already failed would spin for ever. Reading
    // who a server knows is a privileged thing to ask on every one of these engines, so a reader
    // without that privilege meets an empty folder and a sentence, not a broken tree.
    try {
      const list = await listAccounts(session.id)
      set((s) => ({ accounts: { ...s.accounts, [profileId]: list } }))
    } catch (thrown) {
      set((s) => ({
        accounts: { ...s.accounts, [profileId]: { columns: [], rows: [], refs: [] } },
        error: toAppError(thrown),
      }))
    }
  },

  // Cached until disconnect, like tables: a schema read costs one catalogue scan, and the
  // editor asks for it on every keystroke.
  loadTableSchemas: async (profileId, ns) => {
    const { sessions, tableSchemas } = get()
    const session = sessions[profileId]
    const key = namespaceKey(profileId, ns)
    if (!session || tableSchemas[key]) return

    try {
      const tables = await connections.loadTableSchemas(session.id, ns)
      set((s) => ({
        tableSchemas: { ...s.tableSchemas, [key]: tables },
        tableSchemasAt: { ...s.tableSchemasAt, [key]: Date.now() },
      }))
    } catch (thrown) {
      set({ error: toAppError(thrown) })
    }
  },

  freshenTableSchemas: async (profileId, ns, within) => {
    const session = get().sessions[profileId]
    const key = namespaceKey(profileId, ns)
    if (!session || !get().tableSchemas[key]) return
    if (Date.now() - (get().tableSchemasAt[key] ?? 0) < within) return

    try {
      const tables = await connections.loadTableSchemas(session.id, ns)
      set((s) => ({
        tableSchemas: { ...s.tableSchemas, [key]: tables },
        tableSchemasAt: { ...s.tableSchemasAt, [key]: Date.now() },
      }))
    } catch {
      // Nobody asked for this read, so its failure is not one to interrupt them with: what was held
      // still stands, and the next statement they run is what will say the server has gone.
    }
  },

  // A table's shape is cached like its rows are not: the tree draws it, so it is read once
  // per table and re-read only when a schema change or a Refresh says it moved.
  loadStructure: async (profileId, ns, table) => {
    if (get().structures[tableKey(profileId, ns, table)]) return
    await get().refreshStructure(profileId, ns, table)
  },

  refreshStructure: async (profileId, ns, table) => {
    const session = get().sessions[profileId]
    if (!session) return

    try {
      const structure = await schema.loadStructure(session.id, ns, table)
      set((s) => ({
        structures: { ...s.structures, [tableKey(profileId, ns, table)]: structure },
      }))
    } catch (thrown) {
      set({ error: toAppError(thrown) })
    }
  },

  refreshObjects: async (profileId, ns) => {
    if (!(await readNamespace(set, get, profileId, ns))) return

    // Only the shapes somebody has opened are held, so this costs one read per opened table and
    // nothing for the rest — and a migration that added a column to one of them is seen.
    const prefix = `${namespaceKey(profileId, ns)}:`
    const opened = Object.keys(get().structures).filter((key) => key.startsWith(prefix))
    await Promise.all(
      opened.map((key) => get().refreshStructure(profileId, ns, key.slice(prefix.length))),
    )
  },

  refreshBackups: async (profileId, ns) => {
    const session = get().sessions[profileId]
    if (!session) return

    // A folder that could not be read is recorded as **empty, with the reason in the bar** rather
    // than left unset: unset is what "nobody has looked yet" means here, and a list still waiting
    // on a read that already failed would spin for ever.
    try {
      const files = await backupFiles.list(session.id, ns)
      set((s) => ({ backups: { ...s.backups, [namespaceKey(profileId, ns)]: files } }))
    } catch (thrown) {
      set((s) => ({
        backups: { ...s.backups, [namespaceKey(profileId, ns)]: [] },
        error: toAppError(thrown),
      }))
    }
  },

  changeBackups: async (profileId, ns, change) => {
    const session = get().sessions[profileId]
    if (!session) return

    await change(session.id)
    await get().refreshBackups(profileId, ns)
  },

  refreshSchemas: async (profileId, database) => {
    const session = get().sessions[profileId]
    if (!session) return

    try {
      const names = await connections.listSchemas(session.id, database)
      set((s) => {
        // A schema the fresh list no longer carries takes everything read under it along.
        const parent = `${databaseKey(profileId, database)}:`
        const listed = names.map((name) => `${namespaceKey(profileId, namespaceOf(database, name))}:`)
        const keep = <T,>(source: Record<string, T>) =>
          Object.fromEntries(
            Object.entries(source).filter(
              ([key]) =>
                !key.startsWith(parent) || listed.some((prefix) => `${key}:`.startsWith(prefix)),
            ),
          )

        return {
          schemas: { ...s.schemas, [databaseKey(profileId, database)]: names },
          objects: keep(s.objects),
          tableSchemas: keep(s.tableSchemas),
          structures: keep(s.structures),
        }
      })

      await Promise.all(
        names
          .map((name) => namespaceOf(database, name))
          .filter((ns) => isOpened(get(), profileId, ns))
          .map((ns) => get().refreshObjects(profileId, ns)),
      )
    } catch (thrown) {
      set({ error: toAppError(thrown) })
    }
  },

  refreshDatabases: async (profileId) => {
    const names = await readDatabases(set, get, profileId)

    await Promise.all(
      names.map((database) => {
        if (get().schemas[databaseKey(profileId, database)]) {
          return get().refreshSchemas(profileId, database)
        }
        const ns = namespaceOf(database)
        return isOpened(get(), profileId, ns) ? get().refreshObjects(profileId, ns) : undefined
      }),
    )
  },

  // The failure is re-thrown rather than parked in `error`, because a schema change is asked
  // for from a dialog and that dialog is where it has to be answered.
  changeSchema: async (profileId, target, change) => {
    const session = get().sessions[profileId]
    if (!session) return

    await change(session.id)
    // This app made the change and knows which table it touched, so the other shapes are not
    // re-read the way a Refresh, which knows nothing, re-reads them.
    await readNamespace(set, get, profileId, target.namespace)
    if (target.table) await get().refreshStructure(profileId, target.namespace, target.table)
  },

  changeDatabases: async (profileId, change) => {
    const session = get().sessions[profileId]
    if (!session) return

    await change(session.id)
    await readDatabases(set, get, profileId)
  },

  dump: async (profileId, request) => {
    const session = get().sessions[profileId]
    if (!session) return

    try {
      await objectDump.run(session.id, request)
      // The bar holds one failure, so it holds the last outcome: a dump that worked has to take a
      // previous one down or it would read as this dump's.
      set({ error: null })
    } catch (thrown) {
      set({ error: toAppError(thrown) })
    }
  },

  openBackupFolder: async (profileId, namespace) => {
    const session = get().sessions[profileId]
    if (!session) return

    try {
      await backupFiles.openFolder(session.id, namespace)
      set({ error: null })
    } catch (thrown) {
      set({ error: toAppError(thrown) })
    }
  },

  toggleNode: (nodeId) =>
    set((s) => {
      const expanded = new Set(s.expanded)
      if (expanded.has(nodeId)) expanded.delete(nodeId)
      else expanded.add(nodeId)
      return { expanded }
    }),

  reportError: (thrown) => set({ error: toAppError(thrown) }),

  clearError: () => set({ error: null }),
}))

function without<T>(source: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(source).filter(([held]) => held !== key))
}

/**
 * Whether the connection this session belongs to refuses to send anything that writes. It is what a
 * grid asks before it lets a cell be edited, and it is the **session's** own answer — nothing here
 * re-derives what is refused, exactly as nothing re-derives what is confirmed. See `domain.Access`.
 *
 * Sessions are kept by connection and a grid knows only its session's id, which is what this looks
 * up. It answers a boolean, so the selector is referentially stable.
 */
export function useReadOnlySession(sessionId: string | null): boolean {
  return useConnectionsStore((s) =>
    sessionId === null
      ? false
      : Object.values(s.sessions).some((one) => one.id === sessionId && one.readOnly),
  )
}

interface TreeInput {
  profiles: Profile[]
  statuses: Record<string, ConnectionStatus>
  databases: Record<string, string[]>
  schemas: Record<string, string[]>
  objects: Record<string, Objects>
  backups: Record<string, Backup[]>
  accounts: Record<string, AccountList>
  structures: Record<string, TableStructure>
  activeNamespace: Record<string, Namespace>
  databaseFilters: Record<string, string>
}

export function buildTree(input: TreeInput): TreeNode[] {
  return input.profiles.map((profile) => {
    const info = engineInfo(profile.engine)

    return {
      id: connectionNodeId(profile.id),
      kind: 'connection',
      label: profile.name,
      profileId: profile.id,
      engine: info.value,
      environment: profile.environment,
      colour: profile.colour,
      status: input.statuses[profile.id] ?? 'idle',
      // Two connections to one server differ only in their name, and two connections *named*
      // alike differ only in their server — so the row that carries the name carries the server
      // too, and the reader never has to open a dialog to tell them apart.
      // A file has no server, so its row carries the file's own name instead.
      badge: engineInfo(profile.engine).isFile
        ? (profile.database.split(/[\\/]/).pop() ?? '')
        : `${profile.host}:${profile.port}`,
      // The reader's own narrowing, applied where the branch is built and nowhere else: what the
      // *tree* draws of a big server is a reading preference, and the list the store holds is still
      // the whole one — see `setDatabaseFilter`.
      children: [
        ...filterDatabases(
          input.databases[profile.id] ?? [],
          input.databaseFilters[profile.id] ?? '',
        ).map((database) =>
          info.hasSchemas
            ? schemaParentNode(input, info, profile.id, database)
            : namespaceNode(input, info, profile.id, 'database', namespaceOf(database), database),
        ),
        // Under the databases, because it is not one of them: an account is the **server's** and
        // belongs to no namespace, which is why this is the only folder the tree hangs off a
        // connection. It is filled by a read of its own, like the backups folder, and is left out
        // entirely for an engine with no accounts — see `hasAccounts`.
        ...(info.hasAccounts ? [accountsFolder(input, profile.id, info.accountLabel)] : []),
        // The second row that hangs off a connection, and the only one in the whole tree that holds
        // **nothing**: what a server is doing is a list that changes while nobody touches it, so it is
        // read in a tab that can re-read itself rather than drawn as branches nobody could keep up
        // with. Left out for an engine with no server to watch — see `hasMonitor`.
        ...(info.hasMonitor ? [monitorNode(profile.id)] : []),
      ],
    }
  })
}

// A PostgreSQL database holds no tables of its own — its schemas do — so it only carries the
// level below it, and the schema list arrives on first expand.
function schemaParentNode(
  input: TreeInput,
  info: EngineInfo,
  profileId: string,
  database: string,
): TreeNode {
  const names = input.schemas[databaseKey(profileId, database)]

  return {
    id: databaseNodeId(profileId, database),
    kind: 'database',
    label: database,
    profileId,
    namespace: namespaceOf(database),
    ...(names ? { badge: String(names.length) } : {}),
    children: (names ?? []).map((schema) =>
      namespaceNode(input, info, profileId, 'schema', namespaceOf(database, schema), schema),
    ),
  }
}

// The node that owns tables, whichever level of the tree that turns out to be. Its folders are drawn
// whether or not they have been read: they are what the caret is for, and one read fills all of
// them, so a folder with a badge is a folder whose namespace has been opened. A folder for something
// the engine does not have is not drawn at all — see `hasRoutines`.
function namespaceNode(
  input: TreeInput,
  info: EngineInfo,
  profileId: string,
  kind: 'database' | 'schema',
  ns: Namespace,
  label: string,
): TreeNode {
  const held = input.objects[namespaceKey(profileId, ns)]
  const kept = input.backups[namespaceKey(profileId, ns)]
  const active = input.activeNamespace[profileId] ?? NO_NAMESPACE

  // `read` is whether this folder's own source has been looked at, which is what decides if it
  // carries a number: a folder nobody has opened has no badge, not a zero. It defaults to the
  // catalogue read, which fills three of the four; Backups is read separately and says so.
  const folder = (
    folderKind: NodeKind,
    name: string,
    children: TreeNode[],
    read = held !== undefined,
  ): TreeNode => ({
    id: folderNodeId(folderKind, profileId, ns),
    kind: folderKind,
    label: name,
    profileId,
    namespace: ns,
    ...(read ? { badge: String(children.length) } : {}),
    children,
  })

  const objectNode = (objectKind: NodeKind, name: string, extra: Partial<TreeNode> = {}) => ({
    id: `${objectKind}:${namespaceKey(profileId, ns)}:${name}`,
    kind: objectKind,
    label: name,
    profileId,
    namespace: ns,
    ...extra,
  })

  return {
    id: kind === 'schema' ? schemaNodeId(profileId, ns) : databaseNodeId(profileId, ns.database),
    kind,
    label,
    profileId,
    namespace: ns,
    active: active.database === ns.database && active.schema === ns.schema,
    // How much is in here, once it has been read — the one number that says whether a namespace
    // is worth opening. A namespace nobody has opened yet has no number, not a zero.
    ...(held ? { badge: String(namespaceCount(info, held)) } : {}),
    children: [
      folder(
        'tables',
        engineWords(info.value).tables,
        (held?.tables ?? []).map((table) => tableNode(input, info, profileId, ns, table)),
      ),
      // Views is left out for an engine that has none at all, for the reason Functions is: a
      // folder that could only ever be empty is a folder that says nothing — see `hasViews`.
      ...(info.hasViews
        ? [
            folder(
              'views',
              'Views',
              (held?.views ?? []).map((view) => objectNode('view', view)),
            ),
          ]
        : []),
      ...(info.hasRoutines
        ? [
            folder(
              'routines',
              'Functions',
              (held?.routines ?? []).map((routine) =>
                objectNode(routine.procedure ? 'procedure' : 'function', routine.name, {
                  routine,
                  // Two functions of one name differ only in what they take, so the row says which.
                  ...(routine.arguments ? { badge: routine.arguments } : {}),
                }),
              ),
            ),
          ]
        : []),
      // A view whose rows are *stored*. It is its own folder rather than a mark on a view, because
      // what can be done to one differs: it is refreshed, and it cannot be replaced in place.
      ...(info.hasMaterializedViews
        ? [
            folder(
              'materializedViews',
              'Materialized Views',
              (held?.materializedViews ?? []).map((view) => objectNode('materializedView', view)),
            ),
          ]
        : []),
      // A number generator that belongs to the schema rather than to a column, which is why it is a
      // folder here and no folder at all on the engine whose generator is a column's own fact.
      ...(info.hasSequences
        ? [
            folder(
              'sequences',
              'Sequences',
              (held?.sequences ?? []).map((sequence) => objectNode('sequence', sequence)),
            ),
          ]
        : []),
      // Statements the server runs on a schedule of its own. Only the engine that keeps one as a
      // *declaration* has this folder — see `hasEvents`.
      ...(info.hasEvents
        ? [
            folder(
              'events',
              'Events',
              (held?.events ?? []).map((event) => objectNode('event', event)),
            ),
          ]
        : []),
      // A trigger belongs to a *table* and is listed under the namespace all the same, because that
      // is the level every one of these catalogues answers at — and because a trigger is a program
      // rather than part of a table's shape, which is what the folders under a table draw.
      ...(info.hasTriggers
        ? [
            folder(
              'triggers',
              'Triggers',
              (held?.triggers ?? []).map((trigger) =>
                objectNode('trigger', trigger.name, {
                  trigger,
                  // What it fires on, which is the one fact about a trigger a name does not carry.
                  ...(trigger.table ? { badge: trigger.table } : {}),
                }),
              ),
            ),
          ]
        : []),
      // Under the catalogue's own folders, because it is not one of them: what is in here is files
      // on this machine. It is filled by a read of its own rather than by the one the other three
      // share — a folder on disk is not something the server was asked about — which is why it is
      // the one folder whose badge can be there while theirs are not, and the other way round.
      // See `hasBackups`.
      ...(info.hasBackups
        ? [
            folder(
              'backups',
              'Backups',
              (kept ?? []).map((file) => objectNode('backup', file.name)),
              kept !== undefined,
            ),
          ]
        : []),
    ],
  }
}

// How much a namespace holds, which is not the same question on every engine. A table store is
// counted by what it lists; a key space lists one fixed table and always will, so the number worth
// drawing there is how many keys are under it — the driver's own count, since only the server has it.
function namespaceCount(info: EngineInfo, held: Objects): number {
  if (info.keys) return held.keyCount
  return (
    held.tables.length +
    held.views.length +
    (held.routines?.length ?? 0) +
    (held.triggers?.length ?? 0) +
    (held.materializedViews?.length ?? 0) +
    (held.sequences?.length ?? 0) +
    (held.events?.length ?? 0)
  )
}

// A table carries its folders whether or not its shape has been read: they are what the caret is
// for, and the read happens when one of them is opened. Foreign Keys is left out for an engine that
// has no referential constraints of any kind — see `hasForeignKeys`.
function tableNode(
  input: TreeInput,
  info: EngineInfo,
  profileId: string,
  ns: Namespace,
  table: string,
): TreeNode {
  const structure = input.structures[tableKey(profileId, ns, table)]
  const at = (kind: NodeKind) => objectNodeId(kind, profileId, ns, table)

  return {
    id: tableNodeId(profileId, ns, table),
    kind: 'table',
    label: table,
    profileId,
    namespace: ns,
    table,
    children: [
      {
        id: at('fields'),
        kind: 'fields',
        label: 'Fields',
        profileId,
        namespace: ns,
        table,
        ...(structure ? { badge: String(structure.columns.length) } : {}),
        children: (structure?.columns ?? []).map((column) => ({
          id: objectNodeId('field', profileId, ns, table, column.name),
          kind: 'field',
          label: column.name,
          profileId,
          namespace: ns,
          table,
          primaryKey: column.primaryKey,
          // The bare type, not the declared one: six levels of indent leave no room for
          // `character varying(255)`, and the designer is where a field's length is read.
          badge: column.type,
        })),
      },
      {
        id: at('indexes'),
        kind: 'indexes',
        label: 'Indexes',
        profileId,
        namespace: ns,
        table,
        ...(structure ? { badge: String(structure.indexes.length) } : {}),
        children: (structure?.indexes ?? []).map((index) => ({
          id: objectNodeId('index', profileId, ns, table, index.name),
          kind: 'index',
          label: index.name,
          profileId,
          namespace: ns,
          table,
          primaryKey: index.primary,
          badge: index.columns.join(', '),
        })),
      },
      ...(info.hasForeignKeys
        ? [
            {
              id: at('foreignKeys'),
              kind: 'foreignKeys' as NodeKind,
              label: 'Foreign Keys',
              profileId,
              namespace: ns,
              table,
              ...(structure ? { badge: String(structure.foreignKeys.length) } : {}),
              children: (structure?.foreignKeys ?? []).map((key) => ({
                id: objectNodeId('foreignKey', profileId, ns, table, key.name),
                kind: 'foreignKey' as NodeKind,
                label: key.name,
                profileId,
                namespace: ns,
                table,
                badge: `→ ${key.referencedTable}`,
              })),
            },
          ]
        : []),
      // A table's own pieces, beside Fields and Indexes because that is what they are: part of its
      // shape rather than objects of the namespace. The folder is drawn only where this engine
      // names a partition at all — see `hasPartitions` — and is empty for a table that is not cut
      // into any, exactly as Indexes is for a table with none.
      ...(info.hasPartitions
        ? [
            {
              id: at('partitions'),
              kind: 'partitions' as NodeKind,
              label: 'Partitions',
              profileId,
              namespace: ns,
              table,
              ...(structure ? { badge: String(structure.partitions?.length ?? 0) } : {}),
              children: (structure?.partitions ?? []).map((piece) => ({
                id: objectNodeId('partition', profileId, ns, table, piece.name),
                kind: 'partition' as NodeKind,
                label: piece.name,
                profileId,
                namespace: ns,
                table,
                // What this piece holds, which is the one fact about a partition its name does not
                // carry — and the piece's own, where the method beside it is the whole table's.
                ...(piece.bounds ? { badge: piece.bounds } : {}),
              })),
            },
          ]
        : []),
    ],
  }
}

const objectNodeId = (
  kind: NodeKind,
  profileId: string,
  ns: Namespace,
  table: string,
  name = '',
) => `${kind}:${tableKey(profileId, ns, table)}${name === '' ? '' : `:${name}`}`

// The one folder that hangs off a connection rather than a namespace, and the accounts under it.
// It is named in the engine's own word — `Users` on five of them, `Roles` on PostgreSQL, where a
// user is a role that may log in and nothing else — which is `accountLabel`, never a comparison
// against an engine's name.
//
// A leaf carries the whole reference rather than its label, for the reason a routine's row carries
// its arguments: on MySQL an account **is** `name@host` and two rows may share a name.
function accountsFolder(input: TreeInput, profileId: string, label: string): TreeNode {
  const held = input.accounts[profileId]
  const refs = held?.refs ?? []

  return {
    id: accountsFolderNodeId(profileId),
    kind: 'accounts',
    label: `${label}s`,
    profileId,
    ...(held ? { badge: String(refs.length) } : {}),
    children: refs.map((ref) => ({
      id: `account:${profileId}:${accountKey(ref)}`,
      kind: 'account' as NodeKind,
      label: ref.name,
      profileId,
      account: ref,
      // What tells two of one name apart, which on MySQL is the host and on SQL Server and
      // MongoDB the database. Nothing at all where the name already names one.
      ...(ref.host !== '' ? { badge: ref.host } : ref.database !== '' ? { badge: ref.database } : {}),
    })),
  }
}

export const accountsFolderNodeId = (profileId: string) => `accounts:${profileId}`

// What the connection's server is doing. It carries no children and no badge: there is nothing here
// the store has read, because everything this row stands for is read by the tab it opens and re-read
// on that tab's own clock — a count in the sidebar would be a number from a minute ago.
function monitorNode(profileId: string): TreeNode {
  return {
    id: monitorNodeId(profileId),
    kind: 'monitor',
    label: 'Server Monitor',
    profileId,
  }
}

export const monitorNodeId = (profileId: string) => `monitor:${profileId}`
