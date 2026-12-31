import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight, Database, History, Plus, Search, SearchX, Server, X } from 'lucide-react'

import { ObjectTree } from '@/features/connections/ObjectTree'
import type { PickHow, TreeNode } from '@/features/connections/tree'
import { Button } from '@/shared/ui/Button'
import type { MenuItem } from '@/shared/ui/ContextMenu'
import { Empty } from '@/shared/ui/Empty'
import { IconButton } from '@/shared/ui/IconButton'
import { MenuButton } from '@/shared/ui/MenuButton'
import { ICON } from '@/shared/ui/menuIcons'
import { Split, SplitHandle, SplitPanel } from '@/shared/ui/Split'
import { useSidebarSectionsStore, type SidebarSection } from '@/stores/panels'

import { newConnectionItems } from './newMenu'
import { SidebarHistory } from './SidebarHistory'

export interface SidebarProps {
  roots: TreeNode[]
  expanded: ReadonlySet<string>
  /** Every row picked, and the focused one — see `ObjectTree`, which draws the two differently. */
  pickedIds: ReadonlySet<string>
  focusedId: string | null
  filter: string
  onFilterChange: (value: string) => void
  /** What each connection draws of its databases, which is the tree's own control — see `ObjectTree`. */
  databaseFilters: Record<string, string>
  onToggle: (node: TreeNode) => void
  onSelect: (node: TreeNode, how: PickHow) => void
  onActivate: (node: TreeNode) => void
  onDatabaseFilter: (profileId: string, pattern: string) => void
  onNewConnection: () => void
  /**
   * A connection to an **object store**, which is the second kind of thing this tree holds. The plus
   * offers the two as a menu (`newConnectionItems`) and the **empty state offers them as two
   * buttons**, which is the one place they are not a menu: a reader with nothing on the screen is
   * choosing what kind of thing they have, and a menu would hide half the answer behind a press.
   */
  onNewStore: () => void
  menuItemsFor: (node: TreeNode) => MenuItem[]
  /** The grip that moves the tree to the other edge of the window — the shell's, see `SidebarGrip`. */
  dock?: ReactNode
}

export function Sidebar({
  roots,
  expanded,
  pickedIds,
  focusedId,
  filter,
  onFilterChange,
  databaseFilters,
  onToggle,
  onSelect,
  onActivate,
  onDatabaseFilter,
  onNewConnection,
  onNewStore,
  menuItemsFor,
  dock,
}: SidebarProps) {
  const sections = useSidebarSectionsStore((s) => s.open)
  const toggle = useSidebarSectionsStore((s) => s.toggle)

  const connectionsHeader = (
    <SectionHeader
      section="connections"
      open={sections.connections}
      onToggle={toggle}
      icon={<Database size={13} className="text-kind-table" />}
      label="Connections"
    />
  )
  const historyHeader = (
    <SectionHeader
      section="history"
      open={sections.history}
      onToggle={toggle}
      icon={<History size={13} className="text-accent" />}
      label="History"
    />
  )

  const tree = (
    <div className="min-h-0 flex-1">
      {roots.length > 0 ? (
        <ObjectTree
          roots={roots}
          expanded={expanded}
          pickedIds={pickedIds}
          focusedId={focusedId}
          databaseFilters={databaseFilters}
          onToggle={onToggle}
          onSelect={onSelect}
          onActivate={onActivate}
          onDatabaseFilter={onDatabaseFilter}
          menuItemsFor={menuItemsFor}
        />
      ) : filter ? (
        <Empty
          icon={<SearchX size={22} strokeWidth={1.5} />}
          title={`Nothing matches “${filter}”`}
          hint="Only names already read are searched — a database nobody has opened has none yet."
        />
      ) : (
        <Empty
          icon={<Server size={22} strokeWidth={1.5} />}
          title="Nothing connected yet"
          hint="Point this at a database server or at an S3-compatible object store, and everything it holds appears here."
          action={
            // The one place the two are **buttons** rather than a menu, because this is a first
            // run: a reader with nothing on the screen is choosing what kind of thing they have,
            // and a menu would hide half the answer behind a press.
            <span className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="primary" icon={<Plus size={14} />} onClick={onNewConnection}>
                New Connection
              </Button>
              <Button icon={ICON.bucket} onClick={onNewStore}>
                New Object Store
              </Button>
            </span>
          }
        />
      )}
    </div>
  )

  return (
    <aside className="card arrive-side flex h-full min-h-0 flex-col bg-glass">
      {/* The filter bar, over both sections: it narrows the tree, and the History section below is
          short enough to be read without one. */}
      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-line bg-bar/60 pr-1 pl-1.5">
        <div className="flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-line bg-canvas px-1.5 transition-colors focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
          <Search size={12} className="shrink-0 text-faint" />
          <input
            value={filter}
            onChange={(e) => onFilterChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onFilterChange('')
            }}
            placeholder="Filter objects"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-xs text-fg outline-none placeholder:text-faint"
          />
          {filter ? (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => onFilterChange('')}
              className="grid shrink-0 place-items-center text-faint hover:text-fg"
            >
              <X size={12} />
            </button>
          ) : null}
        </div>

        <MenuButton align="end" items={newConnectionItems(onNewConnection, onNewStore)}>
          <IconButton label="New connection or object store" icon={<Plus size={14} />} />
        </MenuButton>

        {dock}
      </div>

      {/* Two sections, each folded by its own header. Both unfolded share the height by a divider
          the reader drags; one folded gives the other all of it, its header kept where it was. */}
      {sections.connections && sections.history ? (
        <Split
          id="vibe-db.sidebar.sections"
          orientation="vertical"
          panelIds={['connections', 'history']}
          className="min-h-0 flex-1"
        >
          <SplitPanel id="connections" defaultSize={65} minSize={15}>
            <div className="flex h-full min-h-0 flex-col">
              {connectionsHeader}
              {tree}
            </div>
          </SplitPanel>
          <SplitHandle orientation="vertical" />
          <SplitPanel id="history" defaultSize={35} minSize={10}>
            <div className="flex h-full min-h-0 flex-col">
              {historyHeader}
              <SidebarHistory />
            </div>
          </SplitPanel>
        </Split>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {connectionsHeader}
          {sections.connections ? tree : null}
          {/* A folded section above an unfolded one sits on top; folded below, it sits at the foot. */}
          {sections.connections ? <div className="border-t border-line" /> : null}
          {historyHeader}
          {sections.history ? <SidebarHistory /> : null}
          {!sections.connections && !sections.history ? <div className="flex-1" /> : null}
        </div>
      )}
    </aside>
  )
}

/** A section's own header: a caret, a glyph and a name, and a press folds or unfolds what is under it. */
function SectionHeader({
  section,
  open,
  onToggle,
  icon,
  label,
}: {
  section: SidebarSection
  open: boolean
  onToggle: (section: SidebarSection) => void
  icon: ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => onToggle(section)}
      className="flex h-6 w-full shrink-0 items-center gap-1.5 bg-bar/60 px-1.5 text-left hover:bg-hover"
    >
      {open ? <ChevronDown size={13} className="text-faint" /> : <ChevronRight size={13} className="text-faint" />}
      {icon}
      <span className="text-2xs font-semibold tracking-wide text-muted uppercase">{label}</span>
    </button>
  )
}
