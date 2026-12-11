import { Columns3, Network, Table2 } from 'lucide-react'

import { engineInfo } from '@/bridge/connections'
import { cn } from '@/lib/cn'
import { useConnectionsStore } from '@/stores/connections'
import { useTabsStore } from '@/stores/tabs'

/**
 * The Connection Hub's strip over a **table**: its rows, its shape and the diagram of the namespace
 * it is in — one table, three ways of looking at it. Each is the thing the tree's own menu opens (a
 * table tab, a design tab, a diagram tab), so the strip is a way between existing tabs and nothing of
 * its own. It is drawn only while the tab in front *is* a table's rows or its design. The statements
 * that create the table are the table toolbar's `DDL`, beside `Transaction`, in every layout.
 */
export function HubObjectStrip() {
  const tab = useTabsStore((s) => s.tabs.find((one) => one.id === s.activeId) ?? null)
  const openTable = useTabsStore((s) => s.openTable)
  const openDesign = useTabsStore((s) => s.openDesign)
  const openDiagram = useTabsStore((s) => s.openDiagram)
  const engine = useConnectionsStore((s) =>
    tab ? (s.profiles.find((one) => one.id === tab.profileId)?.engine ?? '') : '',
  )

  if (tab === null || (tab.kind !== 'table' && tab.kind !== 'design') || tab.table === '') {
    return null
  }

  const info = engineInfo(engine)
  // A key space is one flat table with no shape to design and nothing to draw.
  if (!info.createsTables) return null

  const target = { profileId: tab.profileId, namespace: tab.namespace, table: tab.table }

  const views = [
    { id: 'data', label: info.documents ? 'Documents' : 'Data', icon: Table2, tint: 'text-kind-table', on: tab.kind === 'table', open: () => openTable(target) },
    { id: 'structure', label: 'Structure', icon: Columns3, tint: 'text-kind-field', on: tab.kind === 'design', open: () => openDesign(target) },
    { id: 'diagram', label: 'Diagram', icon: Network, tint: 'text-kind-relation', on: false, open: () => openDiagram(tab.profileId, tab.namespace) },
  ]

  return (
    <nav
      aria-label={`Ways to look at ${tab.table}`}
      className="flex h-9 shrink-0 items-end gap-1 border-b border-line bg-panel px-3"
    >
      {views.map((view) => {
        const Icon = view.icon
        return (
          <button
            key={view.id}
            type="button"
            aria-current={view.on ? 'page' : undefined}
            onClick={view.open}
            className={cn(
              'flex h-8 items-center gap-1.5 border-b-2 px-2.5 text-sm transition-colors',
              view.on
                ? 'border-accent font-medium text-fg'
                : 'border-transparent text-muted hover:text-fg',
            )}
          >
            <Icon size={14} className={view.tint} />
            {view.label}
          </button>
        )
      })}
    </nav>
  )
}
