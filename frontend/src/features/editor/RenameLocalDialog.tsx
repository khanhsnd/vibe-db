import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'

import { queries, type ScriptEdit, type ScriptLocal } from '@/bridge/query'
import { useSchemaSubmit } from '@/features/schema/useSchemaSubmit'
import { Banner } from '@/shared/ui/Banner'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { Field, TextInput } from '@/shared/ui/Field'
import { ICON } from '@/shared/ui/menuIcons'

/** The name being renamed, and the text it was found in — which is the text the edits are for. */
export interface RenamingLocal {
  sessionId: string
  sql: string
  local: ScriptLocal
}

interface RenameLocalDialogProps {
  renaming: RenamingLocal
  onClose: () => void
  onRename: (sql: string, edits: readonly ScriptEdit[]) => void
}

/**
 * A new name for an alias or a `WITH` name, everywhere the statement uses it. It changes the text in
 * the editor and nothing on a server. Which places those are, how the name is quoted and whether it
 * can be done at all are the driver's answers.
 */
export function RenameLocalDialog({ renaming, onClose, onRename }: RenameLocalDialogProps) {
  const { sessionId, sql, local } = renaming
  const [name, setName] = useState(local.name)
  const [refusal, setRefusal] = useState('')
  const { submit, running, error } = useSchemaSubmit(() => {})

  const blocked = local.blocked !== ''
  const unchanged = name.trim() === local.name || name.trim() === ''
  const places = local.uses.length + 1

  const rename = () => {
    if (blocked || unchanged || running) return
    submit(async () => {
      const answer = await queries.renameLocal(sessionId, sql, local.start, name)
      if (answer.refusal !== '') {
        setRefusal(answer.refusal)
        return
      }
      onRename(sql, answer.edits)
      onClose()
    })
  }

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={`Rename ${local.name}`}
      description={
        blocked
          ? 'This name cannot be changed safely.'
          : `Changes ${places} ${places === 1 ? 'place' : 'places'} in this statement, and nothing on the server.`
      }
      icon={ICON.rename}
      footer={
        <>
          <Button onClick={onClose}>{blocked ? 'Close' : 'Cancel'}</Button>
          {blocked ? null : (
            <Button variant="primary" disabled={unchanged || running} onClick={rename}>
              Rename
            </Button>
          )}
        </>
      }
    >
      {blocked ? (
        <Banner tone="warn" icon={<TriangleAlert size={12} />} text={local.blocked} />
      ) : (
        <Field label="New name" error={refusal || error?.message}>
          {(id, invalid) => (
            <TextInput
              id={id}
              invalid={invalid}
              value={name}
              autoFocus
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setRefusal('')
                setName(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') rename()
              }}
            />
          )}
        </Field>
      )}
    </Dialog>
  )
}
