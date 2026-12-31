import { useState } from 'react'
import { Check, ListChecks } from 'lucide-react'

import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'

import type { PendingChange } from './pendingChanges'

interface PendingBarProps {
  /** How many changes are staged — `changeCount`, the number the guard asks with. */
  count: number
  /** Read only when the reader opens the list, so staging a cell costs no walk of the others. */
  list: () => PendingChange[]
  busy: boolean
  onApply: () => void
  onDiscard: () => void
}

const KIND = {
  edit: { word: 'Edit', tint: 'text-warn' },
  add: { word: 'Add', tint: 'text-success' },
  delete: { word: 'Delete', tint: 'text-danger' },
} as const

/**
 * What a grid is holding that the server has not got, and the two ways of settling it. It is drawn
 * only while there is something to settle, so its colour means exactly that.
 */
export function PendingBar({ count, list, busy, onApply, onDiscard }: PendingBarProps) {
  const [reviewing, setReviewing] = useState(false)
  if (count === 0) return null

  const changes = count === 1 ? '1 unsaved change' : `${count} unsaved changes`
  const apply = (
    <Button
      variant="primary"
      icon={<Check size={13} />}
      disabled={busy}
      onClick={() => {
        setReviewing(false)
        onApply()
      }}
    >
      {count === 1 ? 'Apply Change' : `Apply ${count} Changes`}
    </Button>
  )

  return (
    <div
      role="status"
      className="rise-in flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-t border-warn/60 bg-grid-pending px-3 py-1"
    >
      <span className="text-sm font-semibold text-warn">{changes}</span>
      <span className="min-w-0 truncate text-xs text-muted">
        Only on this computer until you apply
      </span>

      <div className="min-w-2 flex-1" />

      <Button variant="toolbar" disabled={busy} onClick={onDiscard}>
        Discard
      </Button>
      <Button
        variant="toolbar"
        icon={<ListChecks size={13} />}
        disabled={busy}
        onClick={() => setReviewing(true)}
      >
        Review
      </Button>
      {apply}

      {reviewing ? (
        <Dialog
          open
          onOpenChange={setReviewing}
          title={changes}
          description="In the order they will be written."
          icon={<ListChecks size={15} />}
          width={560}
          footer={
            <>
              <Button autoFocus onClick={() => setReviewing(false)}>
                Keep Editing
              </Button>
              {apply}
            </>
          }
        >
          <ul className="flex flex-col gap-2">
            {list().map((change) => (
              <li key={change.id} className="rounded-md border border-line bg-canvas px-3 py-2">
                <div className="flex items-baseline gap-2 text-xs">
                  <span className={cn('font-semibold', KIND[change.kind].tint)}>
                    {KIND[change.kind].word}
                  </span>
                  <span className="selectable truncate font-mono text-muted">
                    {change.row || 'new row'}
                  </span>
                </div>
                {change.cells.map((cell) => (
                  <p key={cell.column} className="selectable data-font mt-1 break-all text-fg">
                    <span className="text-muted">{cell.column}: </span>
                    {cell.from === null ? null : (
                      <span className="text-muted line-through">{cell.from}</span>
                    )}
                    {cell.from === null ? null : ' → '}
                    {cell.to}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </div>
  )
}
