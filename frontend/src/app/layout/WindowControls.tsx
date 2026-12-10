import { Moon, Settings, Sun } from 'lucide-react'

import { cn } from '@/lib/cn'
import { IconButton } from '@/shared/ui/IconButton'
import { useTheme } from '@/shared/theme/useTheme'
import { useConnectionsStore } from '@/stores/connections'
import { useUIStore } from '@/stores/ui'

/**
 * The controls that belong to the **window** rather than to a connection: how many saved
 * connections are open, the theme switch and the gear that opens Options. Every layout draws them —
 * across the end of a bar, or down the foot of a rail — so they are one component. The dialog the
 * gear opens is the window's (`optionsOpen`), so it outlives a change of layout made inside it.
 */
export function WindowControls({
  vertical = false,
  className,
  buttonClassName,
}: {
  vertical?: boolean
  className?: string
  /** What a rail's larger buttons add to the two icons, so they line up with the rail's own. */
  buttonClassName?: string
}) {
  const { theme, toggleTheme } = useTheme()
  const setOptionsOpen = useUIStore((s) => s.setOptionsOpen)

  const open = useConnectionsStore((s) => Object.keys(s.sessions).length)
  const saved = useConnectionsStore((s) => s.profiles.length)

  return (
    <div className={cn('flex items-center gap-2', vertical && 'flex-col gap-1', className)}>
      {/* How much the app is holding, where a reader looks before deciding whether to open more:
          how many of the saved connections are live. Nothing at all is saved on a first run, and
          the count would then say only that — so it is not drawn. */}
      {saved > 0 ? (
        <span
          title={`${open} of ${saved} connections open`}
          className={cn(
            'shrink-0 font-mono text-2xs text-muted tabular-nums',
            vertical && 'py-1',
          )}
        >
          <span className={open > 0 ? 'text-success' : 'text-muted'}>{open}</span>
          <span className="text-muted">{` / ${saved}`}</span>
        </span>
      ) : null}

      <IconButton
        label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        icon={
          theme === 'dark' ? (
            <Sun size={vertical ? 17 : 15} className="text-kind-trigger" />
          ) : (
            <Moon size={vertical ? 17 : 15} className="text-kind-schema" />
          )
        }
        onClick={toggleTheme}
        className={buttonClassName}
      />
      <IconButton
        label="Options"
        icon={<Settings size={vertical ? 17 : 15} className="text-fg" />}
        onClick={() => setOptionsOpen(true)}
        className={buttonClassName}
      />
    </div>
  )
}
