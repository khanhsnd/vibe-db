import { useRef, type KeyboardEvent } from 'react'
import { Check } from 'lucide-react'

import { cn } from '@/lib/cn'
import { SHELL_LAYOUTS, type ShellLayout } from '@/shared/theme/appearance'

/**
 * The three arrangements of the window, each drawn as a **thumbnail of itself** — a picture says
 * which is which faster than the names do. It is a radio group: one is always chosen, the arrow keys
 * move between them, and the pick applies at once like every other Option.
 */
export function LayoutPicker({
  value,
  onChange,
}: {
  value: ShellLayout
  onChange: (layout: ShellLayout) => void
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])

  const step = (event: KeyboardEvent, at: number) => {
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (delta === 0) return
    event.preventDefault()
    const next = (at + delta + SHELL_LAYOUTS.length) % SHELL_LAYOUTS.length
    const layout = SHELL_LAYOUTS[next]
    if (!layout) return
    onChange(layout.id)
    buttons.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label="Window layout" className="grid grid-cols-3 gap-3">
      {SHELL_LAYOUTS.map((layout, at) => {
        const chosen = layout.id === value

        return (
          <button
            key={layout.id}
            ref={(element) => {
              buttons.current[at] = element
            }}
            type="button"
            role="radio"
            aria-checked={chosen}
            tabIndex={chosen ? 0 : -1}
            onClick={() => onChange(layout.id)}
            onKeyDown={(event) => step(event, at)}
            className={cn(
              'flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors',
              chosen
                ? 'border-accent bg-accent-subtle ring-1 ring-accent'
                : 'border-line-strong bg-elevated hover:bg-hover',
            )}
          >
            <Thumbnail layout={layout.id} />
            <span className="flex items-center gap-1.5 text-sm font-medium text-fg">
              {chosen ? <Check size={13} className="shrink-0 text-fg" /> : null}
              {layout.label}
            </span>
            <span className="text-xs leading-snug text-muted">{layout.hint}</span>
          </button>
        )
      })}
    </div>
  )
}

/** A window in miniature: bars as strips, the tree as a column, the work area as the canvas. */
function Thumbnail({ layout }: { layout: ShellLayout }) {
  return (
    <span
      aria-hidden
      className="flex h-16 w-full flex-col overflow-hidden rounded border border-line-strong bg-canvas"
    >
      {layout === 'classic' ? (
        <>
          <span className="h-1.5 shrink-0 border-b border-line bg-panel" />
          <span className="flex h-2.5 shrink-0 items-center gap-0.5 border-b border-line bg-panel px-1">
            <span className="h-1 w-3 rounded-sm bg-line-strong" />
            <span className="h-1 w-3 rounded-sm bg-line-strong" />
            <span className="mx-auto h-1.5 w-6 rounded-sm bg-accent" />
          </span>
          <span className="flex min-h-0 flex-1">
            <span className="w-5 shrink-0 border-r border-line bg-panel" />
            <span className="flex-1" />
          </span>
        </>
      ) : null}

      {layout === 'rail' ? (
        <>
          <span className="flex h-2.5 shrink-0 items-center border-b border-line bg-panel px-1">
            <span className="mx-auto h-1.5 w-6 rounded-sm bg-accent" />
          </span>
          <span className="flex min-h-0 flex-1">
            <span className="flex w-2.5 shrink-0 flex-col items-center gap-0.5 border-r border-line bg-panel pt-0.5">
              <span className="h-1 w-1 rounded-sm bg-accent" />
              <span className="h-1 w-1 rounded-sm bg-line-strong" />
              <span className="h-1 w-1 rounded-sm bg-line-strong" />
            </span>
            <span className="w-4 shrink-0 border-r border-line bg-panel" />
            <span className="flex-1" />
          </span>
        </>
      ) : null}

      {layout === 'hub' ? (
        <span className="flex min-h-0 flex-1 rounded border border-env-production">
          <span className="flex w-3 shrink-0 flex-col items-center gap-0.5 border-r border-line bg-bar pt-1">
            <span className="h-1.5 w-1.5 rounded-sm bg-engine-mysql" />
            <span className="h-1.5 w-1.5 rounded-sm bg-engine-postgres" />
            <span className="h-1.5 w-1.5 rounded-sm bg-engine-mongo" />
          </span>
          <span className="w-4 shrink-0 border-r border-line bg-panel" />
          <span className="flex flex-1 flex-col">
            <span className="h-2.5 shrink-0 border-b border-line bg-panel" />
          </span>
        </span>
      ) : null}
    </span>
  )
}
