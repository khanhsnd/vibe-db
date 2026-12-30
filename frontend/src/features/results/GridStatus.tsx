import { useEffect, useState } from 'react'

import { CopyButton } from '@/shared/ui/CopyButton'

const numbers = new Intl.NumberFormat('en-US')

const MORE_ON_SERVER = 'The read had not finished, so the server may have more rows than this.'

/** The age is read in whole seconds at finest, so a second is as often as it can change. */
const AGE_TICK_MS = 1000

/**
 * How many words of the tail are held back from the ellipsis. A read's bounds are the last thing in
 * the statement and the only part of it a page turn moves, so they are exactly what must not be
 * clipped — and `LIMIT 100 OFFSET 0` is four words on both engines. Clipping the column list
 * instead costs nothing, it being the same list on every page.
 */
const PINNED_WORDS = 4

interface GridStatusProps {
  /** The statement that produced the rows, exactly as it ran. */
  statement: string
  /** 1-based place of the row in front, among everything the read holds. */
  record: number
  total: number
  /** A floor rather than a count, the read not having finished. */
  partial?: boolean
  page: number
  pageCount: number
  /** When the rows landed, so how stale they are can be read off the bar. */
  loadedAt: number | null
  /** How long the statement took, where the read says so. */
  elapsedMs?: number | null
}

/**
 * The line under the footer: what ran, where the reader is in what it returned, and how long ago
 * it returned. It is a *status* line rather than a strip of controls, so it carries
 * `--surface-panel` and not the footer's `--surface-bar` — the shade is what says the two are
 * different kinds of thing — and it holds exactly one control, the copy of the statement.
 */
export function GridStatus({
  statement,
  record,
  total,
  partial = false,
  page,
  pageCount,
  loadedAt,
  elapsedMs = null,
}: GridStatusProps) {
  const age = useAge(loadedAt)
  const { head, tail } = splitStatement(statement)

  return (
    <div className="flex h-6 shrink-0 items-stretch border-t border-line bg-panel text-2xs text-muted">
      <div className="flex min-w-0 flex-1 items-center gap-1 px-2">
        {statement === '' ? (
          // A read this side never learned the statement of — one that was stopped — says so,
          // rather than leaving the last statement standing beside rows it did not produce.
          <span className="text-faint">No statement</span>
        ) : (
          // Two spans, so the ellipsis lands where it costs least — see PINNED_WORDS. `selectable`
          // lets a drag pick the statement up as text, which the app otherwise refuses outside a box.
          <span className="selectable flex min-w-0 overflow-hidden font-mono text-accent" title={statement}>
            <span className="min-w-0 truncate">{head}</span>
            {/* A real space rather than a margin, so a copied selection reads `… "users" LIMIT`. */}
            {tail === '' ? null : <span className="shrink-0 whitespace-pre">{` ${tail}`}</span>}
          </span>
        )}
        <CopyButton text={statement} label="Copy statement" />
      </div>

      <span className="flex shrink-0 items-center border-l border-line px-2">
        Record {numbers.format(record)} of{' '}
        <span className="ml-1" title={partial ? MORE_ON_SERVER : undefined}>
          {numbers.format(total)}
          {partial ? '+' : ''}
        </span>
        <span className="ml-1">
          in page {numbers.format(page)} of {numbers.format(pageCount)}
        </span>
      </span>

      {elapsedMs !== null ? (
        <span className="flex shrink-0 items-center border-l border-line px-2">
          {numbers.format(elapsedMs)} ms
        </span>
      ) : null}

      <span className="flex shrink-0 items-center border-l border-line px-2">
        Last Refresh: {ageText(age)}
      </span>
    </div>
  )
}

/** The statement as a head the bar may ellipsize and a tail it may not. */
function splitStatement(statement: string) {
  const words = statement.split(' ')
  if (words.length <= PINNED_WORDS) return { head: statement, tail: '' }

  const at = words.length - PINNED_WORDS
  return { head: words.slice(0, at).join(' '), tail: words.slice(at).join(' ') }
}

/**
 * How long ago the rows landed, ticking. The clock is kept here rather than by the caller, so a
 * grid holding a million rows is not re-rendered once a second to move one word.
 */
function useAge(loadedAt: number | null) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (loadedAt === null) return

    setNow(Date.now())
    const clock = setInterval(() => setNow(Date.now()), AGE_TICK_MS)
    return () => clearInterval(clock)
  }, [loadedAt])

  return loadedAt === null ? null : Math.max(0, now - loadedAt)
}

function ageText(age: number | null) {
  if (age === null) return '—'

  const seconds = Math.floor(age / 1000)
  if (seconds < 60) return `${seconds}s`

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`

  return `${Math.floor(minutes / 60)}h`
}
