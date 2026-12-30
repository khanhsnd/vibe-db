import { Columns3, FileCode2, ListTree, Rows3 } from 'lucide-react'

import type { Namespace } from '@/bridge/connections'
import type { ExportFormat } from '@/bridge/export'
import { CellEditorButton } from '@/features/results/CellEditorButton'
import { ExportMenu } from '@/features/results/ExportMenu'
import { FilterSortButton } from '@/features/results/FilterSortButton'
import { TransactionMenu } from '@/features/results/TransactionMenu'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { InHeader } from '@/shared/ui/HeaderSlot'

import { KeySearch } from './KeySearch'
import type { KeySearch as Search } from './keySpace'

export type PanelKind = 'cell' | 'record' | 'column' | 'ddl'

/**
 * What the strip carries over a **key space** instead of what it carries over a table. Its presence is
 * the whole switch, and it is set from `EngineInfo.keys` — never from an engine's name.
 *
 * Three things go and two arrive. **Filter & Sort** goes because a key space cannot answer it: Redis
 * narrows a read one way, a glob against a key's name, so the twenty operators of the builder are
 * twenty ways of asking for something that would have to be answered by reading every value on the
 * server. The **Cell Editor** toggle goes because that panel is always open there — there is nothing
 * for a toggle to save on five columns, three of them one line long. What arrives is the search that
 * replaces the builder, and **Flatten**, which is how the tree is turned off.
 */
export interface KeySpaceControls {
  search: Search
  onSearchChange: (search: Search) => void
  flatten: boolean
  onFlattenToggle: () => void
}

interface TableToolbarProps {
  active: ReadonlySet<PanelKind>
  onToggle: (kind: PanelKind) => void
  /** Whether the Filter & Sort panel is showing, and how much it is holding — see the button. */
  filterShown: boolean
  filterCount: number
  onFilterToggle: () => void
  /** Left out until there are rows to write, which is what keeps Export off an empty table. */
  onExport?: ((format: ExportFormat) => void) | undefined
  onGenerateCurl?: (() => void) | undefined
  /**
   * The connection these rows are read over, its namespace and its engine — which is what a manual
   * transaction is addressed by, a transaction being a fact of the connection rather than of this
   * tab. See `TransactionMenu`, which draws nothing on an engine that has none.
   */
  sessionId: string
  namespace: Namespace
  engine: string
  /** Run after a Commit or a Rollback, the rows on screen then being about a truth that has moved. */
  onSettled: () => void
  /**
   * Whether the statements that create this table can be shown (`DdlPanel`), toggled as `ddl` in
   * `active`. False where the engine creates no tables or keeps documents, which is what keeps the
   * button off a key space and a collection.
   */
  showsDdl?: boolean
  /** Set only where the namespace is a key space, and then it replaces three of the four above. */
  keySpace?: KeySpaceControls | undefined
}

/**
 * The controls over a table's grid — the panels a reader can open, Filter & Sort, and Export at the
 * end, where every grid keeps it — drawn on the line that names the table (`InHeader`). The grid draws no head
 * strip of its own beneath this one — `headStrip={false}` is what says so.
 */
export function TableToolbar({
  active,
  onToggle,
  filterShown,
  filterCount,
  onFilterToggle,
  onExport,
  onGenerateCurl,
  sessionId,
  namespace,
  engine,
  onSettled,
  showsDdl = false,
  keySpace,
}: TableToolbarProps) {
  return (
    <InHeader>
      <div role="toolbar" className="flex min-w-0 flex-wrap items-center gap-0.5">
        {keySpace ? (
          <>
            <KeySearch search={keySpace.search} onChange={keySpace.onSearchChange} />

            <Button
              variant="toolbar"
              icon={<ListTree size={14} className="text-muted" />}
              aria-pressed={keySpace.flatten}
              onClick={keySpace.onFlattenToggle}
              className={cn(keySpace.flatten && 'bg-selected text-fg')}
            >
              Flatten
            </Button>
          </>
        ) : (
          <>
            <CellEditorButton shown={active.has('cell')} onToggle={() => onToggle('cell')} />

            {/* The whole focused row as a form or as JSON — see `RecordPanel`. A key space has none,
                its key panel being the whole of a row already. */}
            <Button
              variant="toolbar"
              icon={<Rows3 size={14} className="text-muted" />}
              aria-pressed={active.has('record')}
              onClick={() => onToggle('record')}
              title="Show the focused row as a form or as JSON"
            >
              Record
            </Button>

            <FilterSortButton shown={filterShown} count={filterCount} onToggle={onFilterToggle} />
          </>
        )}

        <Button
          variant="toolbar"
          icon={<Columns3 size={14} className="text-muted" />}
          aria-pressed={active.has('column')}
          onClick={() => onToggle('column')}
          className={cn(active.has('column') && 'bg-selected text-fg')}
        >
          Column
        </Button>

        <TransactionMenu
          sessionId={sessionId}
          namespace={namespace}
          engine={engine}
          onSettled={onSettled}
        />

        {showsDdl ? (
          <Button
            variant="toolbar"
            icon={<FileCode2 size={14} className="text-muted" />}
            aria-pressed={active.has('ddl')}
            onClick={() => onToggle('ddl')}
            className={cn(active.has('ddl') && 'bg-selected text-fg')}
          >
            DDL
          </Button>
        ) : null}

        {onExport ? <ExportMenu onExport={onExport} onGenerateCurl={onGenerateCurl} /> : null}
      </div>
    </InHeader>
  )
}
