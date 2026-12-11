import { useEffect, useState, type ReactNode } from 'react'
import { FileCode2, Terminal, X } from 'lucide-react'

import type { Namespace } from '@/bridge/connections'
import { compare } from '@/bridge/compare'
import { toAppError, type AppError } from '@/bridge/errors'
import { Button } from '@/shared/ui/Button'
import { CopyButton } from '@/shared/ui/CopyButton'
import { ErrorStrip } from '@/shared/ui/ErrorStrip'
import { Loading } from '@/shared/ui/Loading'

/**
 * A table's **DDL**: the statements that would create it, as the engine itself spells them, in a
 * panel docked beside the grid the way the Cell Editor is. It is a read — `LoadCreateStatements`,
 * the call a comparison's migration already makes — made when the panel opens, and nothing here
 * writes, lays out or splits what comes back: each statement is drawn as it arrived. **Open in
 * Query** hands them to a new query tab, where running one is the path every statement takes.
 */
export function DdlPanel({
  sessionId,
  namespace,
  table,
  onOpenInQuery,
  onClose,
  dock,
}: {
  sessionId: string
  namespace: Namespace
  table: string
  onOpenInQuery: (sql: string) => void
  onClose: () => void
  /** The controls that move the panel to another side of the grid — see `DdlDock`. */
  dock?: ReactNode
}) {
  const [statements, setStatements] = useState<string[] | null>(null)
  const [error, setError] = useState<AppError | null>(null)

  // Keyed on the namespace's two names rather than its object, which a parent may build afresh.
  const { database, schema } = namespace
  useEffect(() => {
    let live = true
    setStatements(null)
    setError(null)
    compare
      .createStatements(sessionId, { database, schema }, table)
      .then((read) => {
        if (live) setStatements(read)
      })
      .catch((thrown) => {
        if (live) setError(toAppError(thrown))
      })
    return () => {
      live = false
    }
  }, [sessionId, database, schema, table])

  const text = (statements ?? []).join('\n\n')
  const ready = statements !== null && statements.length > 0

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-panel px-2">
        <FileCode2 size={13} aria-hidden className="shrink-0 text-kind-view" />
        <span className="min-w-0 truncate text-xs font-medium text-fg">DDL — {table}</span>

        <div className="min-w-2 flex-1" />

        {ready ? (
          <>
            <CopyButton text={text} label="Copy" />
            <Button
              icon={<Terminal size={14} className="text-kind-routine" />}
              onClick={() => onOpenInQuery(text)}
            >
              Open in Query
            </Button>
          </>
        ) : null}

        {dock ? <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-line" /> : null}
        {dock}

        <button
          type="button"
          aria-label="Close DDL"
          title="Close"
          onClick={onClose}
          className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-hover hover:text-fg"
        >
          <X size={13} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-2">
        {error ? (
          <ErrorStrip error={error} />
        ) : statements === null ? (
          <Loading label="Reading the definition…" />
        ) : (
          <div className="flex flex-col gap-2">
            {statements.map((statement, at) => (
              <pre
                key={at}
                className="selectable data-font overflow-x-auto rounded-md border border-line bg-panel p-3 whitespace-pre text-fg"
              >
                {statement}
              </pre>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
