import { Moon, Settings, Sun } from 'lucide-react'

import { cn } from '@/lib/cn'
import { UpdateButton } from '@/features/settings/UpdateButton'
import { IconButton } from '@/shared/ui/IconButton'
import { useTheme } from '@/shared/theme/useTheme'
import { useConnectionsStore } from '@/stores/connections'
import { useUIStore } from '@/stores/ui'

/**
 * The controls that belong to the **window** rather than to a connection: an update waiting to be
 * taken, how many saved connections are open, the theme switch and the gear that opens Options, drawn
 * across the end of the command bar. The dialog the gear opens is the window's (`optionsOpen`).
 */
export function WindowControls({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const setOptionsOpen = useUIStore((s) => s.setOptionsOpen)

  const open = useConnectionsStore((s) => Object.keys(s.sessions).length)
  const saved = useConnectionsStore((s) => s.profiles.length)

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <UpdateButton />

      {/* How much the app is holding, where a reader looks before deciding whether to open more:
          how many of the saved connections are live. Nothing at all is saved on a first run, and
          the count would then say only that — so it is not drawn. */}
      {saved > 0 ? (
        <span
          title={`${open} of ${saved} connections open`}
          className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-muted tabular-nums"
        >
          <span
            aria-hidden
            className={cn('h-2 w-2 rounded-full', open > 0 ? 'bg-success' : 'bg-line-strong')}
          />
          {`${open} of ${saved} connected`}
        </span>
      ) : null}

      <IconButton
        label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        icon={
          theme === 'dark' ? (
            <Sun size={15} className="text-kind-trigger" />
          ) : (
            <Moon size={15} className="text-kind-schema" />
          )
        }
        onClick={toggleTheme}
      />
      <IconButton
        label="Options"
        icon={<Settings size={15} className="text-fg" />}
        onClick={() => setOptionsOpen(true)}
      />
    </div>
  )
}
