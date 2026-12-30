import type { ReactNode } from 'react'
import { Minus, Plus, RotateCw, Square } from 'lucide-react'

import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'

import { useRefreshKeys } from './refreshKeys'

interface GridFooterProps {
  /**
   * Add and Delete are hidden outright for rows that cannot be written back — which is
   * why the two handlers below belong to a writable grid alone, and a read-only one passes none.
   */
  editable: boolean
  /** Delete needs a subject, which only a selection gives it. */
  selected?: boolean
  busy: boolean
  onAddRow?: (() => void) | undefined
  onDeleteRow?: (() => void) | undefined
  onRefresh: () => void
  /** Only a running statement can be stopped; a grid without one leaves this out. */
  onStop?: (() => void) | undefined
  running?: boolean
  /** The right-hand side: a pager, a source label — whatever the surface counts in. */
  children?: ReactNode
}

/**
 * The action bar under every grid: what a row can be done to on the left, and what the
 * surface counts on the right. It carries its own surface colour so it reads as a bar of
 * controls rather than as another status line.
 *
 * Its buttons refuse focus, so pressing one leaves the keyboard on the grid: adding a row and
 * then pasting into it is one gesture, and it would otherwise land on the button.
 */
export function GridFooter({
  editable,
  selected = false,
  busy,
  onAddRow,
  onDeleteRow,
  onRefresh,
  onStop,
  running = false,
  children,
}: GridFooterProps) {
  // The footer's Refresh is also what F5 and Ctrl+R press — see `refreshKeys.ts`.
  useRefreshKeys(onRefresh, busy)

  return (
    <div
      role="toolbar"
      className="flex h-9 shrink-0 items-center gap-0.5 border-t border-line bg-bar px-1.5 text-xs text-muted"
    >
      <div onMouseDown={(event) => event.preventDefault()} className="flex items-center gap-0.5">
        {editable ? (
          <>
            <Button
              variant="toolbar"
              title="Add row"
              icon={<Plus size={14} className="text-muted" />}
              disabled={busy}
              onClick={onAddRow}
            >
              Add
            </Button>
            <Button
              variant="toolbar"
              title="Delete row"
              icon={<Minus size={14} className="text-muted" />}
              disabled={busy || !selected}
              onClick={onDeleteRow}
            >
              Delete
            </Button>
          </>
        ) : null}

        <Button
          variant="toolbar"
          title="Refresh (F5, Ctrl+R)"
          icon={<RotateCw size={13} className={cn('text-muted', busy && 'animate-spin')} />}
          disabled={busy}
          onClick={onRefresh}
        >
          Refresh
        </Button>

        {onStop ? (
          <IconButton
            label="Stop"
            icon={<Square size={11} fill="currentColor" />}
            disabled={!running}
            onClick={onStop}
            className={running ? 'text-danger hover:text-danger' : ''}
          />
        ) : null}
      </div>

      <div className="min-w-2 flex-1" />

      {children}
    </div>
  )
}
