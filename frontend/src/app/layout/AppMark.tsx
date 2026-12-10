import { Database } from 'lucide-react'

/**
 * The app's own mark and name — the one thing on a bar that is not a control, and what tells the
 * reader at a glance which window of several this is. Its colours are `--brand-mark*`, a step deeper
 * than the accent so the glyph reads at better than 5:1 on both themes.
 */
export function AppMark() {
  return (
    <span className="flex min-w-0 shrink-0 items-center gap-1.5">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-brand-mark text-on-brand-mark ring-1 ring-brand-mark-ring">
        <Database size={14} strokeWidth={2.5} />
      </span>
      <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-fg">Vibe DB</span>
    </span>
  )
}
