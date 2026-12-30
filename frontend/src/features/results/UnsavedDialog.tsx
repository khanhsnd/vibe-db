import { TriangleAlert } from 'lucide-react'

import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { ICON } from '@/shared/ui/menuIcons'
import { useUnsavedStore, type LosingAction } from '@/stores/unsaved'

const CONSEQUENCE: Record<LosingAction, string> = {
  refresh: 'Reading the rows again',
  move: 'Reading different rows',
  rerun: 'Running a statement in this tab',
  close: 'Closing',
  disconnect: 'Disconnecting',
}

/**
 * The question `guardUnsaved` asks. **Keep Editing** holds the focus, so an `Enter` pressed without
 * reading costs nothing.
 */
export function UnsavedDialog() {
  const asking = useUnsavedStore((s) => s.asking)
  const keep = useUnsavedStore((s) => s.keep)
  const discard = useUnsavedStore((s) => s.discard)
  if (asking === null) return null

  const changes = asking.count === 1 ? '1 unsaved change' : `${asking.count} unsaved changes`

  return (
    <Dialog
      open
      onOpenChange={keep}
      title={`Discard ${changes}?`}
      icon={<TriangleAlert size={15} />}
      tone="danger"
      width={440}
      footer={
        <>
          <Button autoFocus onClick={keep}>
            Keep Editing
          </Button>
          <Button variant="danger" icon={ICON.delete} onClick={discard}>
            Discard and Continue
          </Button>
        </>
      }
    >
      <p className="text-sm text-fg">
        {CONSEQUENCE[asking.action]} drops them. They have not been written to the server. To save
        them, keep editing and press Apply.
      </p>
    </Dialog>
  )
}
