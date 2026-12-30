import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  authInfo,
  engineInfo,
  namespaceLabel,
  namespaceOf,
  NO_NAMESPACE,
  toProfileInput,
  type Namespace,
  type Profile,
  type ProfileInput,
} from '@/bridge/connections'
import { startFileDrop } from '@/bridge/filedrop'
import {
  objects as storeObjects,
  toStoreInput,
  type StoreInput,
} from '@/bridge/objects'
import { NewBackupDialog } from '@/features/backup/NewBackupDialog'
import { DumpDialog, type DumpTarget } from '@/features/backup/DumpDialog'
import { RestoreBackupDialog } from '@/features/backup/RestoreBackupDialog'
import { SettingsDialog } from '@/features/settings/SettingsDialog'
import { ToolDialog } from '@/features/dbtool/ToolDialog'
import { ConnectionDialog } from '@/features/connections/ConnectionDialog'
import { ExecuteFileDialog } from '@/features/connections/ExecuteFileDialog'
import { PasswordPrompt } from '@/features/connections/PasswordPrompt'
import {
  hasRows,
  isExpandable,
  isObjectFolder,
  ownsObjects,
  searchTree,
  sourceRefOf,
  type PickHow,
  type TreeNode,
} from '@/features/connections/tree'
import { useConnectionWatch } from '@/features/connections/useConnectionWatch'
import { useTreeMenu } from '@/features/connections/useTreeMenu'
import { TaskDialog } from '@/features/schedule/TaskDialog'
import { UnsavedDialog } from '@/features/results/UnsavedDialog'
import { SchemaDialogs } from '@/features/schema/SchemaDialogs'
import { DownloadDialog } from '@/features/storage/DownloadDialog'
import { StoreDialog } from '@/features/storage/StoreDialog'
import { storeMenuItems } from '@/features/storage/storeMenu'
import { buildStoreTree, isStoreNode } from '@/features/storage/tree'
import { ExportWizard, type ExportTarget } from '@/features/transfer/ExportWizard'
import { ImportWizard, type ImportTarget } from '@/features/transfer/ImportWizard'
import { usePanelRef } from '@/shared/ui/Split'
import { useBackupsStore } from '@/stores/backups'
import { buildTree, useConnectionsStore } from '@/stores/connections'
import { useObjectStoresStore } from '@/stores/objectStores'
import { usePanelsStore } from '@/stores/panels'
import { useSchemaStore } from '@/stores/schema'
import { useSearchesStore } from '@/stores/searches'
import { useSnippetsStore } from '@/stores/snippets'
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'
import { watchForUpdates } from '@/stores/updates'

import { ClassicShell } from './layout/ClassicShell'
import type { ShellProps } from './layout/shell'
import type { StatusInfo } from './layout/status'

export function App() {
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed)
  const sidebarResized = useUIStore((s) => s.sidebarResized)
  const sidebarRef = usePanelRef()
  const sidebarSide = usePanelsStore((s) => s.sidebar)
  const optionsOpen = useUIStore((s) => s.optionsOpen)
  const setOptionsOpen = useUIStore((s) => s.setOptionsOpen)
  const openTab = useTabsStore((s) => s.open)
  const openTable = useTabsStore((s) => s.openTable)
  const openDesign = useTabsStore((s) => s.openDesign)
  const openSource = useTabsStore((s) => s.openSource)
  const openTables = useTabsStore((s) => s.openTables)
  const openBackups = useTabsStore((s) => s.openBackups)
  const openAccounts = useTabsStore((s) => s.openAccounts)
  const openNewAccount = useTabsStore((s) => s.openNewAccount)
  const openMonitor = useTabsStore((s) => s.openMonitor)
  const openConsole = useTabsStore((s) => s.openConsole)
  const openCompare = useTabsStore((s) => s.openCompare)
  const openFind = useTabsStore((s) => s.openFind)
  const openDiagram = useTabsStore((s) => s.openDiagram)
  const activeTab = useTabsStore((s) => s.tabs.find((t) => t.id === s.activeId) ?? null)

  const profiles = useConnectionsStore((s) => s.profiles)
  const sessions = useConnectionsStore((s) => s.sessions)
  const statuses = useConnectionsStore((s) => s.statuses)
  const lostWhy = useConnectionsStore((s) => s.lostWhy)
  useConnectionWatch()
  const databases = useConnectionsStore((s) => s.databases)
  const schemas = useConnectionsStore((s) => s.schemas)
  const objects = useConnectionsStore((s) => s.objects)
  const backups = useConnectionsStore((s) => s.backups)
  const accounts = useConnectionsStore((s) => s.accounts)
  const structures = useConnectionsStore((s) => s.structures)
  const activeNamespace = useConnectionsStore((s) => s.activeNamespace)
  const databaseFilters = useConnectionsStore((s) => s.databaseFilters)
  const setDatabaseFilter = useConnectionsStore((s) => s.setDatabaseFilter)
  const expanded = useConnectionsStore((s) => s.expanded)
  const error = useConnectionsStore((s) => s.error)
  const loadProfiles = useConnectionsStore((s) => s.loadProfiles)
  const loadSnippets = useSnippetsStore((s) => s.load)
  const connect = useConnectionsStore((s) => s.connect)
  const selectNamespace = useConnectionsStore((s) => s.selectNamespace)
  const revealLoneSchema = useConnectionsStore((s) => s.revealLoneSchema)
  const loadObjects = useConnectionsStore((s) => s.loadObjects)
  const loadBackups = useConnectionsStore((s) => s.loadBackups)
  const loadAccounts = useConnectionsStore((s) => s.loadAccounts)
  const loadStructure = useConnectionsStore((s) => s.loadStructure)
  const toggleNode = useConnectionsStore((s) => s.toggleNode)
  const askBackup = useBackupsStore((s) => s.ask)

  const storeProfiles = useObjectStoresStore((s) => s.profiles)
  const storeStatuses = useObjectStoresStore((s) => s.statuses)
  const storeSessions = useObjectStoresStore((s) => s.sessions)
  const storeBuckets = useObjectStoresStore((s) => s.buckets)
  const loadStores = useObjectStoresStore((s) => s.load)
  const connectStore = useObjectStoresStore((s) => s.connect)
  const disconnectStore = useObjectStoresStore((s) => s.disconnect)
  const loadBuckets = useObjectStoresStore((s) => s.loadBuckets)
  const openBucket = useTabsStore((s) => s.openBucket)
  const ask = useSchemaStore((s) => s.ask)

  /**
   * The two halves of the sidebar, concatenated. There is **one tree** — one component, one filter,
   * one colour wash, one selection — and two builders behind it, because a database connection and an
   * object store share nothing but the shape of a row. See `features/storage/tree.ts`.
   *
   * The stores go **after** the databases: this is a database client, and a reader with one bucket
   * and nine servers should not have to scroll past the bucket.
   */
  const roots = useMemo(
    () => [
      ...buildTree({
        profiles,
        statuses,
        databases,
        schemas,
        objects,
        backups,
        accounts,
        structures,
        activeNamespace,
        databaseFilters,
      }),
      ...buildStoreTree({
        profiles: storeProfiles,
        statuses: storeStatuses,
        sessions: storeSessions,
        buckets: storeBuckets,
      }),
    ],
    [
      profiles,
      statuses,
      databases,
      schemas,
      objects,
      backups,
      accounts,
      structures,
      activeNamespace,
      databaseFilters,
      storeProfiles,
      storeStatuses,
      storeSessions,
      storeBuckets,
    ],
  )

  /**
   * Every row the reader has picked, in the order they picked them, and the **last is the focused
   * one** — the same arrangement the grid's own selection has, and for the same reason: everything
   * that acts on one row acts on the last press, and Compare acts on two.
   */
  const [picked, setPicked] = useState<TreeNode[]>([])
  const selected = picked.at(-1) ?? null
  const pickedIds = useMemo(() => new Set(picked.map((node) => node.id)), [picked])
  const [filter, setFilter] = useState('')

  // The tables among what is picked, in the order they were picked. Compare is offered on two of
  // them, and anything that is not a table — a folder, a database — is simply not one of the two.
  const pickedTables = useMemo(
    () =>
      picked.flatMap((node) =>
        hasRows(node) && node.namespace
          ? [{ profileId: node.profileId, namespace: node.namespace, table: node.label }]
          : [],
      ),
    [picked],
  )
  const pickedNamespaces = useMemo(() => {
    const seen = new Set<string>()
    return picked.flatMap((node) => {
      // Engines with schemas put tables under schema children. A selected database therefore
      // contributes every schema already loaded beneath it; schema-less engines contribute the
      // database node itself.
      const candidates = ownsObjects(node)
        ? [node]
        : node.kind === 'database'
          ? (node.children ?? []).filter(ownsObjects)
          : []
      return candidates.flatMap((candidate) => {
        if (!candidate.namespace) return []
        const key = `${candidate.profileId}:${candidate.namespace.database}:${candidate.namespace.schema}`
        if (seen.has(key)) return []
        seen.add(key)
        return [{ profileId: candidate.profileId, namespace: candidate.namespace }]
      })
    })
  }, [picked])

  // Searching narrows the tree it is looking at and opens what it had to open to show a hit, so the
  // reader's own expansion survives the search and is what is left when the box is emptied.
  const search = useMemo(() => searchTree(roots, filter), [roots, filter])
  const shownRoots = search?.roots ?? roots
  const shownExpanded = useMemo(
    () => (search ? new Set([...expanded, ...search.expanded]) : expanded),
    [search, expanded],
  )

  const [dialogProfile, setDialogProfile] = useState<ProfileInput | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  /** The object-store connection being edited, and non-null exactly while that dialog is up. */
  const [storeDraft, setStoreDraft] = useState<StoreInput | null>(null)
  const [storeDialogOpen, setStoreDialogOpen] = useState(false)
  const [promptFor, setPromptFor] = useState<Profile | null>(null)
  /** The connection a file is being run against, and non-null exactly while that dialog is up. */
  const [fileFor, setFileFor] = useState<Profile | null>(null)
  /** Where each transfer wizard is pointed, and non-null exactly while it is up. */
  const [importInto, setImportInto] = useState<ImportTarget | null>(null)
  const [exportFrom, setExportFrom] = useState<ExportTarget | null>(null)
  const [dumpFrom, setDumpFrom] = useState<{ targets: DumpTarget[]; withData: boolean } | null>(null)

  // The two things the window needs before the reader touches anything: the connections the sidebar
  // draws, and the snippet library, which every editor's completion offers whether or not the Snippets
  // pane has ever been opened.
  //
  // The drag-and-drop listeners are here for a different reason: they are what stop the webview doing
  // what a browser does with a dropped file — navigate to it, taking the app off the screen — so they
  // are registered whether or not anything is waiting for a drop. What a bucket does with one is
  // `BucketView`'s.
  useEffect(() => {
    void loadProfiles()
    void loadStores()
    void loadSnippets()
    startFileDrop()
  }, [loadProfiles, loadStores, loadSnippets])

  useEffect(watchForUpdates, [])

  useEffect(() => {
    const panel = sidebarRef.current
    if (!panel) return
    if (sidebarCollapsed) panel.collapse()
    else panel.expand()
    // Moving the tree to the other edge remounts the group it is in, whose panel opens at its own
    // default and has to be told again.
  }, [sidebarCollapsed, sidebarRef, sidebarSide])

  const openNewConnection = useCallback(() => {
    setDialogProfile(null)
    setDialogOpen(true)
  }, [])

  const openDraftConnection = useCallback((draft: ProfileInput) => {
    setDialogProfile(draft)
    setDialogOpen(true)
  }, [])

  const openEditConnection = useCallback((profile: Profile) => {
    setDialogProfile(toProfileInput(profile))
    setDialogOpen(true)
  }, [])

  const openNewStore = useCallback(() => {
    setStoreDraft(null)
    setStoreDialogOpen(true)
  }, [])

  /**
   * Everything a right-click on an object store's row can ask for. They are gathered here rather
   * than in the menu builder for the reason the database ones are: a menu decides *what* is offered
   * and the shell is what has the stores, the tabs and the dialogs to do it with.
   */
  const storeMenu = useMemo(
    () => ({
      onConnect: (profileId: string) => {
        void connectStore(profileId, '').catch(() => {})
      },
      onDisconnect: (profileId: string) => {
        void disconnectStore(profileId)
      },
      onEdit: (profileId: string) => {
        const held = storeProfiles.find((one) => one.id === profileId)
        if (!held) return
        setStoreDraft(toStoreInput(held))
        setStoreDialogOpen(true)
      },
      onRefresh: (profileId: string) => {
        void loadBuckets(profileId)
      },
      onColour: (profileId: string, colour: string) => {
        void useObjectStoresStore.getState().setColour(profileId, colour)
      },
      onRename: (profileId: string) => {
        const held = storeProfiles.find((one) => one.id === profileId)
        if (!held) return
        ask({
          kind: 'prompt',
          title: 'Rename Connection',
          label: 'Name',
          value: held.name,
          submitLabel: 'Rename',
          onSubmit: (name) => useObjectStoresStore.getState().rename(profileId, name),
        })
      },
      onDelete: (profileId: string) => {
        const held = storeProfiles.find((one) => one.id === profileId)
        if (!held) return
        ask({
          kind: 'confirm',
          title: 'Delete Connection',
          message: `${held.name} will be forgotten, along with the secret kept for it. Nothing in the bucket is touched.`,
          submitLabel: 'Delete',
          danger: true,
          onSubmit: () => useObjectStoresStore.getState().remove(profileId),
        })
      },
      onOpenBucket: (profileId: string, bucket: string) => {
        openBucket(profileId, bucket)
      },
      onNewBucket: (profileId: string) => {
        const session = storeSessions[profileId]
        if (!session) return
        ask({
          kind: 'prompt',
          title: 'New Bucket',
          label: 'Bucket name',
          value: '',
          submitLabel: 'Create',
          onSubmit: async (name) => {
            await storeObjects.makeBucket(session.sessionId, name.trim())
            await loadBuckets(profileId)
          },
        })
      },
      onEmptyBucket: (profileId: string, bucket: string) => {
        const session = storeSessions[profileId]
        if (!session) return
        // It names *nothing* — everything in the bucket goes, however much that turns out to be —
        // which is why `domain.ObjectHazard` calls it unfiltered and why the wording says so.
        ask({
          kind: 'confirm',
          title: session.rules.emptyBucket.verb,
          message: `Every object in ${bucket} will be deleted, however many there turn out to be. A bucket does not say how many until they have been read, and none of it can be undone.`,
          submitLabel: session.rules.emptyBucket.verb,
          danger: true,
          onSubmit: async () => {
            await storeObjects.removeFolder(session.sessionId, bucket, '', `empty-${bucket}`)
          },
        })
      },
      onDeleteBucket: (profileId: string, bucket: string) => {
        const session = storeSessions[profileId]
        if (!session) return
        ask({
          kind: 'confirm',
          title: session.rules.deleteBucket.verb,
          message: `${bucket} will be deleted. Most services refuse a bucket that still holds anything, so empty it first.`,
          submitLabel: session.rules.deleteBucket.verb,
          danger: true,
          onSubmit: async () => {
            await storeObjects.removeBucket(session.sessionId, bucket)
            await loadBuckets(profileId)
          },
        })
      },
    }),
    [storeProfiles, storeSessions, connectStore, disconnectStore, loadBuckets, openBucket, ask],
  )

  const startConnect = useCallback(
    (profile: Profile) => {
      // A cloud identity has no password to ask for: one is signed for at the moment of
      // connecting, and a prompt would be a box the reader has nothing to type into.
      // A file has no account behind it, so there is no password to ask for either.
      const asks = !authInfo(profile.auth).minted && !engineInfo(profile.engine).isFile
      if (!profile.hasPassword && asks) {
        setPromptFor(profile)
        return
      }
      void connect(profile.id, '').catch((thrown) => {
        if (thrown instanceof Error && 'code' in thrown && thrown.code === 'BAD_CREDENTIALS') {
          setPromptFor(profile)
        }
      })
    },
    [connect],
  )

  // Each level loads what the level below it will need: a PostgreSQL database its schemas, any
  // of a namespace's object folders that namespace's objects, and any of a table's three folders
  // that table's shape. One read fills all of them either way.
  const revealNode = useCallback(
    (node: TreeNode) => {
      // The one folder that hangs off a *connection*: it has no namespace, so it is read before
      // the guard below sends every namespace-less node away.
      if (node.kind === 'accounts') void loadAccounts(node.profileId)

      const ns = node.namespace
      if (!ns) return

      // A database holding a single schema opens straight through to that schema's tables.
      if (node.kind === 'database' && !ownsObjects(node)) {
        void revealLoneSchema(node.profileId, ns.database)
      }
      if (ownsObjects(node) || isObjectFolder(node)) void loadObjects(node.profileId, ns)
      // Backups is not one of those object folders and is not filled by their read: it is a folder
      // on this machine, and nothing the catalogue answered with would ever mention it.
      if (node.kind === 'backups') void loadBackups(node.profileId, ns)
      if (node.table !== undefined) void loadStructure(node.profileId, ns, node.table)
    },
    [revealLoneSchema, loadObjects, loadBackups, loadAccounts, loadStructure],
  )

  // Opening a closed connection means dialling it: a disconnected connection node still carries
  // an (empty) child list, so a plain toggle only spins the caret over nothing. The store expands
  // the node itself once the session lands.
  const toggleTreeNode = useCallback(
    (node: TreeNode) => {
      if (node.kind === 'connection' && !sessions[node.profileId]) {
        const profile = profiles.find((p) => p.id === node.profileId)
        if (profile && statuses[node.profileId] !== 'connecting') startConnect(profile)
        return
      }

      // A store's own caret does the same thing for the same reason: a shut one has listed nothing,
      // so opening it means dialling it — and the buckets arrive with the session.
      if (node.kind === 'store' && !storeSessions[node.profileId]) {
        if (storeStatuses[node.profileId] !== 'connecting') {
          void connectStore(node.profileId, '').catch(() => {})
        }
        return
      }

      toggleNode(node.id)
      revealNode(node)
    },
    [
      sessions,
      profiles,
      statuses,
      startConnect,
      toggleNode,
      revealNode,
      storeSessions,
      storeStatuses,
      connectStore,
    ],
  )

  // A view's rows are read exactly as a table's are, so they open the same tab — and land in it
  // read-only, since no column of a view is a primary key and no single stored row is named.
  const openNodeRows = useCallback(
    (node: TreeNode) => {
      if (!hasRows(node) || !node.namespace) return
      openTable({ profileId: node.profileId, namespace: node.namespace, table: node.label })
    },
    [openTable],
  )

  // A console opens where the reader already is on that connection: the namespace the tree has
  // selected, or the one the profile connects to, so the first statement typed has somewhere to run.
  const openConnectionConsole = useCallback(
    (profile: Profile) => {
      openConsole(profile.id, activeNamespace[profile.id] ?? namespaceOf(profile.database))
    },
    [openConsole, activeNamespace],
  )

  // A query tab on one connection, in one namespace — or, where none is named, wherever the
  // connection is pointed. The command bar and the tree's own New Query both open it.
  const openQuery = useCallback(
    (profileId: string, namespace: Namespace | undefined) => {
      const count = useTabsStore.getState().tabs.filter((tab) => tab.kind === 'query').length

      openTab({
        kind: 'query',
        title: `Query ${count + 1}`,
        profileId,
        namespace: namespace ?? activeNamespace[profileId] ?? NO_NAMESPACE,
        sql: '',
      })
    },
    [openTab, activeNamespace],
  )

  const databaseMenuFor = useTreeMenu(
    {
      onConnect: startConnect,
      onEditConnection: openEditConnection,
      onConsole: openConnectionConsole,
      onExecuteFile: setFileFor,
      onOpenRows: openTable,
      onDesign: openDesign,
      onOpenSource: openSource,
      onImport: setImportInto,
      onExport: setExportFrom,
      onCompare: openCompare,
      onFind: openFind,
      onDiagram: openDiagram,
      onBackups: openBackups,
      onAccounts: openAccounts,
      onNewAccount: openNewAccount,
      onMonitor: openMonitor,
      onDump: (targets, withData) => setDumpFrom({ targets, withData }),
      onNewQuery: openQuery,
    },
    pickedTables,
    pickedNamespaces,
  )

  // One tree, two menus, and which one a row gets is the row's own kind. `ObjectTree` is handed one
  // function and never learns there were two.
  const menuItemsFor = useCallback(
    (node: TreeNode) =>
      isStoreNode(node)
        ? storeMenuItems(node, storeSessions[node.profileId] ?? null, storeMenu)
        : databaseMenuFor(node),
    [databaseMenuFor, storeMenu, storeSessions],
  )

  // Selecting reads nothing and dials nothing, and expanding stays the caret's job. The one
  // thing it opens is the Tables folder's own list, which is what that folder *is* to a reader:
  // the tree draws the names, and the list beside it draws what the catalogue keeps about them.
  //
  // What a press does to the pick is `how`'s: a plain one starts over, `Ctrl` toggles this row
  // beside whatever is there, and a right-click that landed *inside* the pick leaves it whole so
  // that the pair a menu is about survives being right-clicked. Only a press that names one row
  // reads a namespace or opens a list — picking a second table is not travelling to it.
  const selectNode = useCallback(
    (node: TreeNode, how: PickHow) => {
      if (how === 'add') {
        setPicked((current) =>
          current.some((one) => one.id === node.id)
            ? current.filter((one) => one.id !== node.id)
            : [...current, node],
        )
        return
      }

      if (how === 'menu' && picked.length > 1 && pickedIds.has(node.id)) return
      setPicked([node])

      // The node that owns tables is the one a query tab can run against. A PostgreSQL
      // database is not that node — its schemas are — so selecting one names nothing.
      if (node.namespace && ownsObjects(node)) selectNamespace(node.profileId, node.namespace)

      // Neither of the folders that open a list is opened by picking a *second* row, and none of
      // them is opened twice by the caret, which does its own expanding — see `PickHow`.
      const opens = how === 'replace' || how === 'caret'

      // Users is the third such folder and the only one that names no namespace, an account being
      // the server's. It opens and expands together for the reason Backups does: the tree has room
      // for the names and the grid beside it has room for everything the catalogue keeps.
      if (opens && node.kind === 'accounts') {
        openAccounts(node.profileId)
        if (how === 'replace') toggleTreeNode(node)
        return
      }

      // The server monitor is the one row here that holds nothing, so there is nothing to expand
      // beside opening it: a press *is* the open.
      if (opens && node.kind === 'monitor') {
        openMonitor(node.profileId)
        return
      }
      if (!opens || node.namespace === undefined) return

      if (node.kind === 'tables') openTables(node.profileId, node.namespace)

      // Backups is the one folder a plain press also *expands*: the tree has room for the names
      // and the grid beside it has room for the date, the size and the comment, and a reader
      // reaching for a backup wants whichever of the two is nearer.
      if (node.kind === 'backups') {
        openBackups(node.profileId, node.namespace)
        if (how === 'replace') toggleTreeNode(node)
      }
    },
    [
      picked.length,
      pickedIds,
      selectNamespace,
      openTables,
      openBackups,
      openAccounts,
      openMonitor,
      toggleTreeNode,
    ],
  )

  // A table opens its data rather than its folders, even though it now has folders to open: the
  // caret is what expands, and a double-click on a table has always meant "show me the rows".
  //
  // A routine and a trigger have no rows and no folders, and a definition is the whole of what they
  // are — so that is what opens, which is the same promise under a different word.
  const activateNode = useCallback(
    (node: TreeNode) => {
      // An account has no rows and no folders, and the editor is the whole of what it is — the
      // same promise a routine's row makes under a different word.
      if (node.kind === 'account' && node.account) {
        openAccounts(node.profileId, node.account)
        return
      }
      if (node.kind === 'monitor') {
        openMonitor(node.profileId)
        return
      }
      // A bucket has no folders in the tree — its prefixes are drawn in the grid — so a double-click
      // is the open, which is the promise a table's makes under the word this surface has for it.
      if (node.kind === 'bucket') {
        openBucket(node.profileId, node.bucket ?? node.label)
        return
      }

      const ref = sourceRefOf(node)
      if (hasRows(node)) openNodeRows(node)
      else if (ref && node.namespace) {
        openSource({ profileId: node.profileId, namespace: node.namespace, ref })
      } else if (isExpandable(node)) toggleTreeNode(node)
    },
    [toggleTreeNode, openNodeRows, openSource, openAccounts, openMonitor, openBucket],
  )

  // A new editor inherits the selected connection and namespace, falling back to
  // whichever connection is open.
  const newQuery = useCallback(() => {
    openQuery(selected?.profileId ?? Object.keys(sessions)[0] ?? '', selected?.namespace)
  }, [openQuery, selected, sessions])

  /**
   * Taking a backup from the bar, of wherever the reader already is — the selected row's namespace,
   * falling back to whichever connection is open, exactly as New Query picks its target.
   *
   * It is `null` where there is nothing to back up, which is what greys the button: no live
   * connection, or one whose engine has no such thing — see `hasBackups`. A button that opened a
   * dialog only to have the Go side refuse it would be asking the reader to find that out twice.
   */
  /**
   * Which object store the reader is looking at, which is what the bar draws `New Bucket` from —
   * and `null` everywhere else, which is what leaves `New Query` in that slot. A bucket has no
   * statements, so the two are one slot rather than one live button and one dead one.
   *
   * The tab in front decides, falling back to the row picked in the tree, exactly as the status bar
   * does — and it is `null` on a connection that refuses a write, since a button that opened a
   * dialog only to be refused would be asking the reader to find that out twice.
   */
  const storeInFront = useMemo(() => {
    const id =
      activeTab?.kind === 'bucket'
        ? activeTab.profileId
        : selected && isStoreNode(selected)
          ? selected.profileId
          : ''
    const held = id === '' ? undefined : storeSessions[id]
    return held && !held.rules.createBucket.refused ? held : null
  }, [activeTab, selected, storeSessions])

  const newBucket = useMemo(() => {
    if (storeInFront === null) return null
    return () => storeMenu.onNewBucket(storeInFront.profileId)
  }, [storeInFront, storeMenu])

  const newBackup = useMemo(() => {
    // A store has no namespace to back up, so the button is dead while the reader is looking at one
    // rather than quietly backing up whichever database happened to be open.
    if (activeTab?.kind === 'bucket' || (selected && isStoreNode(selected))) return null

    const profileId = selected?.profileId ?? Object.keys(sessions)[0] ?? ''
    if (profileId === '' || !sessions[profileId]) return null

    const engine = profiles.find((profile) => profile.id === profileId)?.engine ?? ''
    if (!engineInfo(engine).hasBackups) return null

    const namespace = selected?.namespace ?? activeNamespace[profileId] ?? NO_NAMESPACE
    if (namespace.database === '') return null

    return () => askBackup({ profileId, namespace })
  }, [activeTab, selected, sessions, profiles, activeNamespace, askBackup])

  /**
   * The search box on the bar: Find in Schema on wherever the reader is — the tab in front, then the
   * row picked in the tree, then whichever connection is open, exactly as the bar chooses what to
   * name. It opens the tab the tree's `Find in Schema…` opens, puts the text in it, and presses its
   * Find; the read is the tab's own, so there is no second way of searching.
   */
  const searchData = useMemo(() => {
    if (activeTab?.kind === 'bucket' || (selected && isStoreNode(selected))) return null

    const profileId = activeTab?.profileId || selected?.profileId || Object.keys(sessions)[0] || ''
    const session = sessions[profileId]
    if (!session) return null

    const fromTab = activeTab && activeTab.profileId === profileId ? activeTab.namespace : undefined
    const fromTree = selected && selected.profileId === profileId ? selected.namespace : undefined
    const namespace = fromTab ?? fromTree ?? activeNamespace[profileId] ?? NO_NAMESPACE
    if (namespace.database === '') return null

    return (text: string) => {
      const tabs = useTabsStore.getState()
      const id = tabs.openFind(profileId, namespace)
      tabs.editFind(id, { text })
      const tab = useTabsStore.getState().tabs.find((one) => one.id === id)
      if (!tab || tab.kind !== 'find' || text === '') return
      void useSearchesStore.getState().find(id, session.id, {
        database: tab.namespace.database,
        schema: tab.namespace.schema,
        text,
        scope: tab.scope,
        mode: tab.mode,
        caseInsensitive: tab.caseInsensitive,
      })
    }
  }, [activeTab, selected, sessions, activeNamespace])

  /**
   * A start page card: the connection's own caret, which dials it (and
   * asks for a password where one is needed) or unfolds it — and the row selected, so the bar and
   * New Query follow it.
   */
  const openConnection = useCallback(
    (profileId: string) => {
      const root = roots.find((node) => node.kind === 'connection' && node.profileId === profileId)
      if (!root) return
      const open = root.status === 'connected' || root.status === 'lost'
      if (!open || !expanded.has(root.id)) toggleTreeNode(root)
      selectNode(root, 'replace')
    },
    [roots, expanded, toggleTreeNode, selectNode],
  )

  // The bar reports the connection the reader is *looking at* — the tab in front, or the row they
  // have selected where no tab is open. Reporting whichever session happened to be first would
  // name one server while the grid under it drew another's rows.
  const status = useMemo<StatusInfo>(() => {
    // An object store is the second kind of connection, so the bar reports one of those too — and
    // it is answered first, because its profile is in a different store and would otherwise fall
    // through to the idle branch below and report a connection that is open as closed.
    const storeTab = activeTab?.kind === 'bucket' ? activeTab : null
    const storeId = storeTab?.profileId ?? (selected && isStoreNode(selected) ? selected.profileId : '')
    if (storeId !== '') {
      const store = storeProfiles.find((one) => one.id === storeId)
      const held = storeSessions[storeId]
      return {
        status: held ? 'connected' : (storeStatuses[storeId] ?? 'idle'),
        name: store?.name ?? null,
        target: store?.target ?? null,
        // A store has no engine chip: what it speaks is a provider, and the bar names it from
        // the name rather than pretending one of the seven engines is at the far end.
        engine: null,
        environment: store?.environment ?? '',
        serverVersion: null,
        readOnly: held?.readOnly ?? false,
        // It has no namespaces at all, so there is none to name.
        namespace: storeTab?.bucket ?? '',
        connections: Object.keys(sessions).length + Object.keys(storeSessions).length,
        rowCount: null,
        elapsedMs: null,
        error: null,
      }
    }

    const profileId = activeTab?.profileId ?? selected?.profileId ?? Object.keys(sessions)[0] ?? ''
    const session = sessions[profileId]
    const profile = profiles.find((p) => p.id === profileId)
    const open = Object.keys(sessions).length

    if (!session) {
      return {
        status: error ? 'error' : 'idle',
        name: profile?.name ?? null,
        target: error ? error.message : null,
        engine: profile?.engine ?? null,
        environment: profile?.environment ?? '',
        serverVersion: null,
        // Nothing is open, so nothing is refusing anything: read-only is a fact of a *session*.
        readOnly: false,
        namespace: '',
        connections: open,
        rowCount: null,
        elapsedMs: null,
        // The failure is already standing where the server would be, so it is not said twice.
        error: null,
      }
    }

    const ns = activeTab?.namespace ?? activeNamespace[profileId] ?? NO_NAMESPACE
    const lost = statuses[profileId] === 'lost'

    return {
      status: lost ? 'lost' : 'connected',
      name: profile?.name ?? null,
      target: session.target,
      engine: profile?.engine ?? null,
      environment: profile?.environment ?? '',
      serverVersion: session.serverVersion,
      readOnly: session.readOnly,
      namespace: namespaceLabel(ns),
      connections: open,
      rowCount: null,
      elapsedMs: null,
      // A live connection has its host to report, so a failure nothing was waiting on gets a fact of
      // its own instead — otherwise the one action asked for from a menu rather than from a dialog,
      // a dump, could fail with nowhere to say so.
      error: lost ? (lostWhy[profileId] ?? null) : (error?.message ?? null),
    }
  }, [
    activeTab,
    selected,
    sessions,
    statuses,
    lostWhy,
    profiles,
    activeNamespace,
    error,
    storeProfiles,
    storeSessions,
    storeStatuses,
  ])

  // Everything the window is handed. It places these and decides nothing — see `ShellProps`.
  const shell: ShellProps = {
    actions: {
      onNewConnection: openNewConnection,
      onDraftConnection: openDraftConnection,
      onNewStore: openNewStore,
      onNewQuery: newQuery,
      onNewBucket: newBucket,
      onBackup: newBackup,
      onSearchData: searchData,
      onOpenConnection: openConnection,
    },
    status,
    sidebar: {
      roots: shownRoots,
      expanded: shownExpanded,
      pickedIds,
      focusedId: selected?.id ?? null,
      filter,
      onFilterChange: setFilter,
      databaseFilters,
      onToggle: toggleTreeNode,
      onSelect: selectNode,
      onActivate: activateNode,
      onDatabaseFilter: setDatabaseFilter,
      onNewConnection: openNewConnection,
      onNewStore: openNewStore,
      menuItemsFor,
    },
    sidebarRef,
    onSidebarResize: sidebarResized,
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ClassicShell {...shell} />

      <SettingsDialog open={optionsOpen} onOpenChange={setOptionsOpen} />


      <ConnectionDialog open={dialogOpen} initial={dialogProfile} onOpenChange={setDialogOpen} />

      <StoreDialog
        open={storeDialogOpen}
        initial={storeDraft}
        onOpenChange={setStoreDialogOpen}
      />

      <DownloadDialog />

      <ExecuteFileDialog
        profile={fileFor}
        onOpenChange={(open) => {
          if (!open) setFileFor(null)
        }}
      />

      <ImportWizard
        target={importInto}
        onOpenChange={(open) => {
          if (!open) setImportInto(null)
        }}
      />

      <ExportWizard
        target={exportFrom}
        onOpenChange={(open) => {
          if (!open) setExportFrom(null)
        }}
      />

      <NewBackupDialog />
      <DumpDialog
        target={dumpFrom?.targets ?? null}
        withData={dumpFrom?.withData ?? true}
        onClose={() => setDumpFrom(null)}
      />

      <RestoreBackupDialog />

      <ToolDialog />

      {/* The one dialog here that belongs to no connection: a job names the one it dials. */}
      <TaskDialog />

      <SchemaDialogs />

      <UnsavedDialog />

      <PasswordPrompt
        open={promptFor !== null}
        target={promptFor ? `${promptFor.user}@${promptFor.host}:${promptFor.port}` : ''}
        onOpenChange={(open) => {
          if (!open) setPromptFor(null)
        }}
        onSubmit={(password, remember) => {
          if (promptFor) void connect(promptFor.id, password, remember).catch(() => {})
          setPromptFor(null)
        }}
      />
    </div>
  )
}
