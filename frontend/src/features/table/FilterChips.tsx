import { ArrowDown, ArrowUp, Filter, Plus, X } from 'lucide-react'
import type { ReactNode } from 'react'

import {
  conditionLabel,
  countConditions,
  replaceAt,
  type Criterion,
  type Group,
} from '@/features/results/filter'
import type { SortKey } from '@/features/results/resultSet'
import { cn } from '@/lib/cn'

/**
 * What a table tab is narrowed and ordered by, **as a line of chips** while the Filter & Sort panel
 * is shut. It is the same conditions the panel spells — the root group's own children, one chip each —
 * and taking a chip off is the panel's own delete, so the two can never disagree about what the read
 * asked for. A group in parentheses is one chip, opened in the panel; a condition the reader set
 * aside (unticked) is drawn struck through, because it is written down and narrows nothing.
 */
export function FilterChips({
  criteria,
  sort,
  onCriteriaChange,
  onSortChange,
  onOpenPanel,
}: {
  criteria: Group
  sort: readonly SortKey[]
  onCriteriaChange: (next: Group) => void
  onSortChange: (next: SortKey[]) => void
  onOpenPanel: () => void
}) {
  // Nothing in force draws no bar at all: an empty line of chips is a row of chrome saying nothing,
  // and the toolbar's Filter button is still one press away.
  if (criteria.children.length === 0 && sort.length === 0) return null

  const joined = criteria.conjunction === 'or' ? 'OR' : 'AND'

  return (
    <div
      role="list"
      aria-label="Filter and sort"
      className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line bg-panel px-2 py-1.5"
    >
      <Filter size={13} aria-hidden className="shrink-0 text-accent" />

      {criteria.children.map((child, at) => (
        <span key={at} role="listitem" className="flex items-center gap-1.5">
          {at > 0 ? <span className="text-2xs font-medium text-muted">{joined}</span> : null}
          <Chip
            label={chipLabel(child)}
            off={!child.enabled}
            onOpen={onOpenPanel}
            onRemove={() => onCriteriaChange(replaceAt(criteria, [at], null))}
          />
        </span>
      ))}

      {sort.map((key, at) => (
        <span key={`sort:${key.column}`} role="listitem">
          <Chip
            label={key.column}
            icon={key.descending ? <ArrowDown size={11} /> : <ArrowUp size={11} />}
            onOpen={onOpenPanel}
            onRemove={() => onSortChange(sort.filter((_, index) => index !== at))}
          />
        </span>
      ))}

      <button
        type="button"
        onClick={onOpenPanel}
        className="flex h-6 items-center gap-1 rounded-full border border-dashed border-line-strong px-2 text-xs text-muted hover:border-accent hover:text-fg"
      >
        <Plus size={11} />
        Condition
      </button>
    </div>
  )
}

function chipLabel(node: Criterion): string {
  if (node.kind === 'condition') return conditionLabel(node)
  const count = countConditions(node)
  return `( ${count} ${count === 1 ? 'condition' : 'conditions'} )`
}

function Chip({
  label,
  icon,
  off = false,
  onOpen,
  onRemove,
}: {
  label: string
  icon?: ReactNode
  off?: boolean
  onOpen: () => void
  onRemove: () => void
}) {
  return (
    <span className="flex h-6 max-w-[22rem] items-center rounded-full border border-line-strong bg-elevated text-xs">
      <button
        type="button"
        onClick={onOpen}
        title={off ? `${label} — set aside, narrows nothing` : label}
        className={cn(
          'flex min-w-0 items-center gap-1 rounded-l-full py-0.5 pr-1 pl-2.5 hover:bg-hover',
          off ? 'text-muted line-through' : 'text-fg',
        )}
      >
        {icon ? <span className="shrink-0 text-accent">{icon}</span> : null}
        <span className="truncate font-mono">{label}</span>
      </button>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        title="Remove"
        onClick={onRemove}
        className="grid h-6 w-6 shrink-0 place-items-center rounded-r-full text-muted hover:bg-hover hover:text-danger"
      >
        <X size={12} />
      </button>
    </span>
  )
}
