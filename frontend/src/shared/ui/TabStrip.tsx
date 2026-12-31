import { cn } from '@/lib/cn'

import { ActiveMarker } from './ActiveMarker'

/**
 * The strip across the top of a dialog that is **tabs and not a wizard**.
 *
 * The two transfer wizards ask one question a screen because their answers depend on each other —
 * what a delimiter is worth asking about depends on the format. A dialog that uses this has no such
 * dependency: every tab is already answered, so a reader who wants the default presses the button
 * on the screen it opened on, and reaching the third answer never means passing the second.
 *
 * **Every tab is reachable at any time**, which is the whole difference, so nothing here can be
 * disabled.
 */
export function TabStrip<T extends string>({
  tabs,
  at,
  onMove,
}: {
  tabs: readonly T[]
  at: T
  onMove: (to: T) => void
}) {
  return (
    <div role="tablist" className="relative flex shrink-0 gap-1 border-b border-line bg-bar px-2 py-1.5">
      <ActiveMarker track={at} className="tab-marker rounded-md" />
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === at}
          onClick={() => onMove(tab)}
          className={cn(
            'relative rounded-md px-3 py-1 text-xs font-medium transition-colors',
            tab === at
              ? 'text-fg' : 'text-muted hover:text-fg',
          )}
        >
          {tab}
        </button>
      ))}
    </div>
  )
}
