import { Download, RotateCw } from 'lucide-react'

import { Button } from '@/shared/ui/Button'
import { useUpdatesStore } from '@/stores/updates'

/**
 * The one button an update is taken with, drawn on the command bar and in Options → Updates. It is
 * **not drawn at all** until a different version is published, and then says what pressing it does
 * next: download it, or restart into it.
 */
export function UpdateButton() {
  const info = useUpdatesStore((s) => s.info)
  const phase = useUpdatesStore((s) => s.phase)
  const error = useUpdatesStore((s) => s.error)
  const update = useUpdatesStore((s) => s.update)
  const restart = useUpdatesStore((s) => s.restart)

  if (!info?.available) return null

  const failure = error ? [error.message, error.detail].filter(Boolean).join('\n') : undefined

  if (phase === 'ready' || phase === 'restarting') {
    return (
      <Button
        variant="primary"
        icon={<RotateCw size={14} />}
        disabled={phase === 'restarting'}
        title={failure ?? `Close Vibe DB, install ${info.latestVersion} and open it again`}
        onClick={() => void restart()}
      >
        {phase === 'restarting' ? 'Restarting…' : 'Restart to update'}
      </Button>
    )
  }

  const label =
    phase === 'downloading'
      ? 'Downloading…'
      : phase === 'failed'
        ? 'Update failed, retry'
        : `Update to ${info.latestVersion}`
  const hint =
    info.platform === 'windows'
      ? `Download ${info.latestVersion}`
      : info.command
        ? `Open the release page, or run: ${info.command}`
        : 'Open the release page'

  return (
    <Button
      variant={phase === 'failed' ? 'danger' : 'primary'}
      icon={<Download size={14} />}
      disabled={phase === 'downloading' || phase === 'checking'}
      title={failure ?? hint}
      onClick={() => void update()}
    >
      {label}
    </Button>
  )
}
