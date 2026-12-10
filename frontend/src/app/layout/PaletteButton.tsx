import { Search } from 'lucide-react'

import { cn } from '@/lib/cn'
import { useUIStore } from '@/stores/ui'

/**
 * What opens the Ctrl K palette with a pointer — a search box that is a button, which is how a reader
 * recognises one. `compact` is the narrow form for a bar that has other things on it.
 */
export function PaletteButton({ compact = false }: { compact?: boolean }) {
  const setOpen = useUIStore((s) => s.setPaletteOpen)

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-keyshortcuts="Control+K"
      title="Search commands, tabs and tables (Ctrl K)"
      className={cn(
        'flex h-7 min-w-0 items-center gap-2 rounded-md border border-line-strong bg-canvas px-2 text-sm text-muted transition-colors hover:border-accent hover:text-fg',
        compact ? 'w-56' : 'w-full max-w-[32rem]',
      )}
    >
      <Search size={14} aria-hidden className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1 truncate text-left">Search commands, tabs, tables…</span>
      <kbd className="shrink-0 rounded border border-line-strong px-1.5 font-mono text-2xs text-muted">
        Ctrl K
      </kbd>
    </button>
  )
}
