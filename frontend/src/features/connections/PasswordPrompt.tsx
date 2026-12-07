import { useEffect, useState } from 'react'
import { KeyRound, Plug } from 'lucide-react'

import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { Checkbox, Field, PasswordInput } from '@/shared/ui/Field'

interface PasswordPromptProps {
  open: boolean
  target: string
  onOpenChange: (open: boolean) => void
  /** `remember` is the Save password box, ticked unless the reader unticks it. */
  onSubmit: (password: string, remember: boolean) => void
}

export function PasswordPrompt({ open, target, onOpenChange, onSubmit }: PasswordPromptProps) {
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)

  useEffect(() => {
    if (open) {
      setPassword('')
      setRemember(true)
    }
  }, [open])

  const submit = () => {
    onOpenChange(false)
    onSubmit(password, remember)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Password required"
      description={target}
      icon={<KeyRound size={15} />}
      width={360}
      footer={
        <>
          <Button variant="default" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" icon={<Plug size={13} />} onClick={submit}>
            Connect
          </Button>
        </>
      }
    >
      <Field label="Password">
        {(id) => (
          <PasswordInput
            id={id}
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        )}
      </Field>
      <Checkbox
        label="Save password in Windows Credential Manager"
        checked={remember}
        onChange={(e) => setRemember(e.target.checked)}
      />
    </Dialog>
  )
}
