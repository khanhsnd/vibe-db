import { useEffect, useState } from 'react'
import { FileCode2, Terminal } from 'lucide-react'

import type { Namespace } from '@/bridge/connections'
import { compare } from '@/bridge/compare'
import { toAppError, type AppError } from '@/bridge/errors'
import { Button } from '@/shared/ui/Button'
import { CopyButton } from '@/shared/ui/CopyButton'
import { Dialog } from '@/shared/ui/Dialog'
import { ErrorStrip } from '@/shared/ui/ErrorStrip'
import { Loading } from '@/shared/ui/Loading'

/**
 * A table's **DDL**: the statements that would create it, as the engine itself spells them. It is a
 * read — `LoadCreateStatements`, the call a comparison's migration already makes — and nothing here
 * writes, lays out or splits what comes back: each statement is drawn as it arrived. **Open in
 * Query** hands them to a new query tab, where running one is the path every statement takes.
 */
export function DdlDialog({
  target,
  onClose,
  onOpenInQuery,
}: {
  target: { sessionId: string; namespace: Namespace; table: string } | null
  onClose: () => void
  onOpenInQuery: (sql: string) => void
}) {
  const [statements, setStatements] = useState<string[] | null>(null)
  const [error, setError] = useState<AppError | null>(null)

  useEffect(() => {
    if (target === null) return
    let live = true
    setStatements(null)
    setError(null)
    compare
      .createStatements(target.sessionId, target.namespace, target.table)
      .then((read) => {
        if (live) setStatements(read)
      })
      .catch((thrown) => {
        if (live) setError(toAppError(thrown))
      })
    return () => {
      live = false
    }
  }, [target])

  const text = (statements ?? []).join('\n\n')

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={`DDL — ${target?.table ?? ''}`}
      description="The statements that create this table, as the server spells them."
      icon={<FileCode2 size={15} />}
      width={760}
      footer={
        <>
          {statements !== null && statements.length > 0 ? (
            <>
              <CopyButton text={text} label="Copy" />
              <Button
                icon={<Terminal size={14} className="text-kind-routine" />}
                onClick={() => {
                  onOpenInQuery(text)
                  onClose()
                }}
              >
                Open in Query
              </Button>
            </>
          ) : null}
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {error ? (
        <ErrorStrip error={error} />
      ) : statements === null ? (
        <div className="h-40">
          <Loading label="Reading the definition…" />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {statements.map((statement, at) => (
            <pre
              key={at}
              className="selectable data-font overflow-x-auto rounded-md border border-line bg-canvas p-3 whitespace-pre text-fg"
            >
              {statement}
            </pre>
          ))}
        </div>
      )}
    </Dialog>
  )
}
