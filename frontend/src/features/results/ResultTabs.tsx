import { useState, type ReactNode } from 'react'

import { cn } from '@/lib/cn'
import { ActiveMarker } from '@/shared/ui/ActiveMarker'

export interface ResultPaneDef {
  id: string
  label: string
  content: ReactNode
}

interface ResultTabsProps {
  panes: ResultPaneDef[]
  /**
   * The pane in front, for a surface whose *toolbar* acts on it — the designer's Add and Delete
   * mean a different thing over each of its lists. Left out, the strip keeps its own selection.
   */
  selectedId?: string
  onSelect?: (id: string) => void
}

/**
 * The tab strip over the output panel. A further pane — messages, profile, history —
 * is one more entry in the list the caller passes; nothing here needs to change.
 */
export function ResultTabs({ panes, selectedId, onSelect }: ResultTabsProps) {
  const [ownId, setOwnId] = useState(panes[0]?.id ?? '')
  const shownId = selectedId ?? ownId
  const select = onSelect ?? setOwnId
  const active = panes.find((pane) => pane.id === shownId) ?? panes[0]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="tablist"
        className="relative flex h-8 shrink-0 items-center gap-0.5 border-b border-line bg-panel px-1"
      >
        <ActiveMarker track={active?.id ?? ''} className="tab-marker rounded-md" />
        {panes.map((pane) => (
          <button
            key={pane.id}
            type="button"
            role="tab"
            aria-selected={pane.id === active?.id}
            onClick={() => select(pane.id)}
            className={cn(
              'relative h-6 rounded-md px-3 text-xs font-medium transition-colors',
              pane.id === active?.id
                ? 'text-fg'
                : 'text-muted hover:bg-hover hover:text-fg',
            )}
          >
            {pane.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1">{active?.content}</div>
    </div>
  )
}
