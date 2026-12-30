import { LoaderCircle, Wifi, WifiOff } from 'lucide-react'

import { STATUS_WORDS } from '@/features/connections/connectionSummary'
import type { ConnectionStatus } from '@/features/connections/tree'
import { cn } from '@/lib/cn'

import type { StatusInfo } from './status'

/** The pill's colour is its status, the one fact it carries — a glyph and a word in the same tint. */
const TINTS: Record<ConnectionStatus, string> = {
  connected: 'border-success/40 bg-success/10 text-success',
  connecting: 'border-warn/40 bg-warn/10 text-warn',
  lost: 'border-danger/40 bg-danger/10 text-danger',
  error: 'border-danger/40 bg-danger/10 text-danger',
  idle: 'border-line-strong bg-panel text-muted',
}

function Glyph({ status }: { status: ConnectionStatus }) {
  if (status === 'connecting') return <LoaderCircle size={13} aria-hidden className="animate-spin" />
  if (status === 'connected') return <Wifi size={13} aria-hidden />
  return <WifiOff size={13} aria-hidden />
}

/**
 * Whether the connection the tab in front is pointed at is open, on the bar at the top of every
 * layout — the same `StatusInfo.status` the search box's dot reads, said in words so it is read at
 * a glance rather than hunted for. Which connection it is goes in the hover, the search box beside
 * it already naming it.
 */
export function ConnectionPill({ status, className }: { status: StatusInfo; className?: string }) {
  // A failure with no connection in front is not a connection's — the status bar says it — so the
  // pill reads as nothing being connected rather than as a dial that went wrong.
  const state = status.status === 'error' && status.name === null ? 'idle' : status.status
  const words = STATUS_WORDS[state]
  // The box's dot and the count at the end of the bar already say a connection is open, so the pill is
  // drawn for what a reader has to act on or wait for.
  if (state === 'connected') return null

  // A dial that failed says where it was going; a connection that was lost says what went wrong.
  const why =
    state === 'error' && status.target
      ? `: ${status.target}`
      : state === 'lost' && status.error
        ? `: ${status.error}`
        : ''

  return (
    <span
      role="status"
      title={status.name ? `${status.name} — ${words}${why}` : words}
      className={cn(
        'flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap',
        TINTS[state],
        className,
      )}
    >
      <Glyph status={state} />
      {words}
    </span>
  )
}
