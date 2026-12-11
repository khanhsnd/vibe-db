import type { AccountRef } from '@/bridge/accounts'
import type { Engine, Namespace, Routine, Trigger } from '@/bridge/connections'
import type { SourceRef } from '@/bridge/schema'

/**
 * A folder is named after what it holds — `tables`, `views`, `routines`, `triggers` — the way a
 * table's own folders are, so a right-click knows what it is over without a second field to say so.
 */
export type NodeKind =
  | 'connection'
  // A connection to an **object store** and the buckets under it. They are two kinds in this list
  // rather than a tree of their own because there is one sidebar: a bucket beside a database is what
  // a reader actually has, and the tree, the filter, the colour wash and the context menu are all
  // already written. What is *not* here is a prefix — a folder inside a bucket is drawn in the grid,
  // for the reason a key space's colons are: it is a reading of a page and asks the service nothing.
  // See features/storage/tree.ts.
  | 'store'
  | 'bucket'
  | 'database'
  | 'schema'
  | 'tables'
  | 'views'
  | 'routines'
  | 'triggers'
  // The three folders only some engines have. Each is drawn where the engine has that object and
  // left out entirely where it has not — see `hasMaterializedViews`, `hasSequences`, `hasEvents`.
  | 'materializedViews'
  | 'sequences'
  | 'events'
  // The one folder under a namespace that stands for nothing on the server, and the files in it:
  // a shelf on this machine. It is filled by a read of its own — see `isObjectFolder`.
  | 'backups'
  | 'backup'
  // The one folder that hangs off a **connection** rather than a namespace, and the accounts in
  // it. An account is the server's and belongs to no database, which is why it is at that level.
  | 'accounts'
  | 'account'
  // What the connection's server is *doing*, which hangs off the connection for the same reason and
  // holds nothing: it is a leaf that opens a tab, there being no list of processes worth drawing six
  // levels deep in a sidebar.
  | 'monitor'
  | 'table'
  | 'view'
  | 'procedure'
  | 'function'
  | 'trigger'
  | 'materializedView'
  | 'sequence'
  | 'event'
  | 'fields'
  | 'field'
  | 'indexes'
  | 'index'
  | 'foreignKeys'
  | 'foreignKey'
  // A table's own pieces, which are part of its *shape* rather than objects of the namespace —
  // which is why they sit under the table beside Fields and Indexes.
  | 'partitions'
  | 'partition'

/**
 * Whether a connection is open. `lost` is a session that is still held but whose server stopped
 * answering — the network dropped, the server went down — found by the liveness check in
 * `useConnectionWatch`. It goes back to `connected` by itself once the server answers again.
 */
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'lost' | 'error'

export interface TreeNode {
  id: string
  kind: NodeKind
  label: string
  profileId: string
  /** Where this node's tables live. Absent on a connection, which has no namespace yet. */
  namespace?: Namespace
  /** The table this node belongs to, on a table node and everything the tree draws under one. */
  table?: string
  children?: TreeNode[]
  /** The engine this connection speaks, which is drawn as its chip. Only a connection has one. */
  engine?: Engine
  /**
   * The object-storage service this connection speaks, drawn as its own chip. Only a `store` row has
   * one, and it is a *second* field rather than a value of `engine` because the two are different
   * lists: an engine is a driver and a provider is a preset — see `providerInfo`.
   */
  provider?: string
  /** The bucket a `bucket` row stands for, which is what a tab is opened on. */
  bucket?: string
  /**
   * What this connection is *for*, drawn as the stripe down its row. Only a connection has one:
   * everything under it belongs to that connection and inherits the warning by being under it.
   */
  environment?: string
  /**
   * The colour the reader marked this connection with. Only a connection has one, and everything
   * under it is washed with it by being under it — see `flatten`.
   */
  colour?: string
  status?: ConnectionStatus
  active?: boolean
  badge?: string
  /** A field that is part of the primary key, which the tree marks with a key rather than an icon. */
  primaryKey?: boolean
  /** The routine a `procedure` or `function` row stands for, which is what a drop is addressed to. */
  routine?: Routine
  /** The trigger a `trigger` row stands for — its name *and* its table, which is what names one. */
  trigger?: Trigger
  /**
   * The account an `account` row stands for. It is the whole reference and not the label, because
   * on MySQL an account **is** `name@host` and two rows of the folder may share a name.
   */
  account?: AccountRef
}

/**
 * What a press means for what the tree has picked. It mirrors the grid's own rule, which is the
 * one the reader already knows: a plain press starts over, `Ctrl`/`Cmd` adds beside what is there,
 * and a right-click leaves a pick it landed *inside* standing so a pair can be acted on whole.
 *
 * The tree differs from the grid in one way and deliberately: `Ctrl` **toggles**. A rectangle
 * cannot be split, which is why the grid only ever adds; a list of rows can, and taking the wrong
 * table back out of a pair is the commonest correction there is.
 *
 * `caret` is a press on the chevron, which picks the row exactly as a press on it does and differs
 * in one thing: the caret **does its own expanding**, so anything that opens a branch on a plain
 * press must not open it again here — that would be two toggles and no movement.
 */
export type PickHow = 'replace' | 'add' | 'menu' | 'caret'

export interface FlatNode {
  node: TreeNode
  depth: number
  expanded: boolean
  expandable: boolean
  /** The colour of the connection this row belongs to, inherited from the root of its branch. */
  colour: string
}

export function isExpandable(node: TreeNode): boolean {
  return node.children !== undefined
}

const OBJECT_FOLDERS: ReadonlySet<NodeKind> = new Set([
  'tables',
  'views',
  'routines',
  'triggers',
  'materializedViews',
  'sequences',
  'events',
])

/**
 * Whether this node is one of a namespace's object folders. All of them are filled by one read,
 * so opening any of them asks for the same thing.
 *
 * `backups` is deliberately not one. Nothing about it comes off the catalogue, so opening it must
 * not make the read the other three share — a folder of files does not go to the server.
 */
export function isObjectFolder(node: TreeNode): boolean {
  return OBJECT_FOLDERS.has(node.kind)
}

/**
 * Whether this node is the one that holds the object folders, and so the one whose namespace
 * addresses tables. A MySQL database is that node; a PostgreSQL database is not, because its
 * children are schemas and they hold the folders. It is *any* folder and not the first one,
 * because a search hands back a namespace narrowed to whichever of its folders held a hit.
 */
export function ownsObjects(node: TreeNode): boolean {
  return node.children?.some(isObjectFolder) ?? false
}

/**
 * Whether this node's rows can be opened in a data tab: a table, or either kind of view, all three
 * of which are read with the same statement. A materialized view is here for the plainest of
 * reasons — its rows are *stored*, so there is even less doubt that a read of it is a read of rows.
 */
export function hasRows(node: TreeNode): boolean {
  return node.kind === 'table' || node.kind === 'view' || node.kind === 'materializedView'
}

/**
 * What this row names, for the objects a definition is opened and dropped by. It is here rather
 * than in a menu because it is a fact about the *node*: three of the four kinds are not identified
 * by their label alone — a routine carries the arguments that tell two of one name apart, and a
 * trigger carries the table it fires on.
 *
 * `null` is a row that names nothing this way, which is every other row in the tree and a routine
 * or trigger row the catalogue never filled in.
 */
export function sourceRefOf(node: TreeNode): SourceRef | null {
  // The four kinds a name alone identifies. A `NodeKind` and a `SourceKind` are the same word for
  // all of them, which is why one entry does for four and never a map of one-line branches.
  if (
    node.kind === 'view' ||
    node.kind === 'materializedView' ||
    node.kind === 'sequence' ||
    node.kind === 'event'
  ) {
    return { kind: node.kind, name: node.label, arguments: '', table: '' }
  }

  if (node.kind === 'trigger') {
    const trigger = node.trigger
    return trigger
      ? { kind: 'trigger', name: trigger.name, arguments: '', table: trigger.table }
      : null
  }

  if (node.kind !== 'function' && node.kind !== 'procedure') return null

  const routine = node.routine
  return routine
    ? {
        kind: routine.procedure ? 'procedure' : 'function',
        name: routine.name,
        arguments: routine.arguments,
        table: '',
      }
    : null
}

const FOLDERS: ReadonlySet<NodeKind> = new Set([
  'tables',
  'views',
  'routines',
  'triggers',
  'materializedViews',
  'sequences',
  'events',
  'backups',
  'accounts',
  'fields',
  'indexes',
  'foreignKeys',
  'partitions',
])

/**
 * Whether this node is a heading rather than something in the catalogue. It is what decides how a
 * badge reads — a folder's is how many are inside, and a leaf's is a fact about the thing itself:
 * a field's type, an index's columns, the table a key points at — and it is what keeps a folder out
 * of the filter, `Tables` sitting under every namespace and so matching nothing worth showing.
 *
 */
export function isFolder(node: TreeNode): boolean {
  return FOLDERS.has(node.kind)
}

export interface TreeSearch {
  roots: TreeNode[]
  /** The folders above a hit, which are opened whatever the reader had left open. */
  expanded: ReadonlySet<string>
}

/**
 * The tree narrowed to the rows whose name holds `query`, and `null` when nothing was typed. A
 * folder never matches — `Tables` sits under every namespace, so matching it would say nothing —
 * and a hit keeps its own children shut, the reader having asked for that row rather than for
 * everything under it. Only what has been read is searched: the tree fills a level at a time, so a
 * namespace nobody has opened holds no names to find.
 */
export function searchTree(roots: TreeNode[], query: string): TreeSearch | null {
  const needle = query.trim().toLowerCase()
  if (needle === '') return null

  const expanded = new Set<string>()

  const keep = (node: TreeNode): TreeNode | null => {
    if (!FOLDERS.has(node.kind) && node.label.toLowerCase().includes(needle)) return node

    const children = (node.children ?? []).map(keep).filter((child) => child !== null)
    if (children.length === 0) return null

    expanded.add(node.id)
    return { ...node, children }
  }

  return { roots: roots.map(keep).filter((root) => root !== null), expanded }
}

export function flatten(roots: TreeNode[], expanded: ReadonlySet<string>): FlatNode[] {
  const visible: FlatNode[] = []

  // A colour is set on a connection and inherited by everything under it, which is the whole of
  // what "this connection is the blue one" means: a database of it is that connection's database.
  const walk = (nodes: TreeNode[], depth: number, colour: string) => {
    for (const node of nodes) {
      const expandable = isExpandable(node)
      const isOpen = expandable && expanded.has(node.id)
      const own = node.colour ?? colour
      visible.push({ node, depth, expanded: isOpen, expandable, colour: own })
      if (isOpen && node.children?.length) walk(node.children, depth + 1, own)
    }
  }

  walk(roots, 0, '')
  return visible
}
