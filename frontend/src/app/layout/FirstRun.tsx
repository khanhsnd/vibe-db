import { useMemo, useState } from 'react'

import {
  emptyProfileInput,
  ENGINES,
  engineInfo,
  withEngine,
  type ProfileInput,
} from '@/bridge/connections'
import { parseConnectionString } from '@/features/connections/connectionString'
import { EngineIcon } from '@/features/connections/EngineIcon'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { ICON } from '@/shared/ui/menuIcons'

const TILE =
  'flex h-16 items-center gap-3 rounded-lg border border-line bg-panel px-3.5 text-left text-base font-medium text-fg transition-colors hover:bg-hover'

/**
 * What the work area says while nothing at all is saved: paste a connection string, or pick what to
 * connect to. Both open the ordinary connection dialog with what is known already filled in, so there
 * is one form, one Test and one Save.
 */
export function FirstRun({
  onDraft,
  onNewStore,
}: {
  onDraft: (draft: ProfileInput) => void
  onNewStore: () => void
}) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => parseConnectionString(text), [text])
  const typed = text.trim() !== ''

  return (
    <div className="scroll-thin h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-[760px] flex-col justify-center gap-7 px-5 py-10">
        <h1 className="text-title font-semibold tracking-tight text-fg">Connect to a database</h1>

        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (parsed.ok) onDraft(parsed.form)
          }}
        >
          <label htmlFor="connection-string" className="text-base text-muted">
            Paste a connection string
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="connection-string"
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="connection-string-read"
              placeholder="postgres://user@host:5432/database"
              className="h-12 min-w-0 flex-[1_1_320px] rounded-lg border border-line-strong bg-panel px-3.5 font-mono text-base text-fg outline-none placeholder:text-faint focus:border-accent"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!parsed.ok}
              className="h-12 rounded-lg px-6 text-base font-semibold"
            >
              Continue
            </Button>
          </div>
          <p
            id="connection-string-read"
            role="status"
            className={cn(
              'min-h-5 text-sm',
              !typed ? 'text-muted' : parsed.ok ? 'text-success' : 'text-warn',
            )}
          >
            {!typed
              ? 'You can check everything before it is saved.'
              : parsed.ok
                ? summary(parsed.form, parsed.ignored)
                : parsed.reason}
          </p>
        </form>

        <section aria-labelledby="pick-engine" className="flex flex-col gap-3">
          <h2 id="pick-engine" className="text-base text-muted">
            Or fill in the details for
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ENGINES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className={TILE}
                onClick={() => onDraft(withEngine(emptyProfileInput(), value))}
              >
                <EngineIcon engine={value} className="h-6 w-6 rounded-md p-0.5" />
                {label}
              </button>
            ))}
            <button type="button" className={TILE} onClick={onNewStore}>
              <span className="grid h-6 w-6 place-items-center text-kind-bucket">{ICON.bucket}</span>
              Object store
            </button>
          </div>
        </section>

        <p className="text-sm text-muted">
          Passwords go to your system's credential store, never into a file.
        </p>
      </div>
    </div>
  )
}

/** What was read out of the text. The password is said to be there and never repeated. */
function summary(form: ProfileInput, ignored: string[]): string {
  const { label, isFile } = engineInfo(form.engine)
  const parts = isFile
    ? [label, form.database]
    : [
        label,
        `host ${form.host}:${form.port}`,
        form.database && `database ${form.database}`,
        form.user && `user ${form.user}`,
        form.password && 'with a password',
      ]
  const left = ignored.length === 0 ? '' : `. Not used: ${ignored.join(', ')}`
  return parts.filter(Boolean).join(', ') + left
}
