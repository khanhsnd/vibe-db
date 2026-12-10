import { Lock, TextSearch, X } from 'lucide-react'
import { useState } from 'react'

import { EnvironmentBadge } from '@/features/connections/EnvironmentDot'
import { StatusDot } from '@/features/connections/StatusDot'
import { cn } from '@/lib/cn'

import type { StatusInfo } from './status'

interface SearchDataBoxProps {
  /** Find in Schema with the text typed — `ShellActions.onSearchData`. `null` greys the box. */
  onSearch: ((text: string) => void) | null
  /** Where a search would go, which is what the box names beside the text. */
  status: StatusInfo
  className?: string
}

/**
 * The search box on the bar: type, press Enter, and Find in Schema opens on the namespace in front
 * with the search already running — the same tab and the same read the tree's `Find in Schema…`
 * gives. It takes the place the connection banner had, so it still says, small, **where** it will
 * search: the status dot, the connection and namespace, read-only, and the environment badge — a
 * production server is not something a reader should learn about from a result.
 *
 * Its glyph is the database colour's text-search rather than the accent's magnifier, so beside the
 * Ctrl K box on the Activity Rail the two read as two different searches. A dead box is not faded —
 * fading would take its placeholder under 4.5:1 — it says why it is dead instead.
 */
export function SearchDataBox({ onSearch, status, className }: SearchDataBoxProps) {
  const [text, setText] = useState('')
  const disabled = onSearch === null
  const where = [status.name, status.namespace].filter(Boolean).join(' · ')

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        if (onSearch && text.trim() !== '') onSearch(text)
      }}
      title={
        disabled
          ? 'Connect, and open a database, to search its data'
          : `Find in Schema — every table of ${where || 'this database'}`
      }
      className={cn(
        'flex h-7 w-full min-w-0 max-w-[34rem] items-center gap-2 rounded-md border border-line-strong px-2 transition-colors',
        disabled
          ? 'cursor-not-allowed bg-panel'
          : 'bg-canvas focus-within:border-accent hover:border-accent',
        className,
      )}
    >
      <TextSearch size={14} aria-hidden className="shrink-0 text-kind-database" />
      <input
        type="search"
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && text !== '') {
            event.stopPropagation()
            setText('')
          }
        }}
        aria-label="Search data"
        placeholder={disabled ? 'Search data — connect to a database first' : 'Search data…'}
        className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
      />

      {text !== '' ? (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => setText('')}
          className="shrink-0 rounded p-0.5 text-muted hover:bg-hover hover:text-fg"
        >
          <X size={12} />
        </button>
      ) : null}

      {where !== '' ? (
        <span className="flex min-w-0 max-w-[45%] shrink items-center gap-1.5 border-l border-line pl-2 text-2xs text-muted">
          <StatusDot status={status.status} className="h-2 w-2 shrink-0" />
          <span className="truncate font-mono">{where}</span>
        </span>
      ) : null}

      {status.readOnly ? (
        <Lock size={11} aria-label="Read-only" className="shrink-0 text-warn" />
      ) : null}

      <EnvironmentBadge environment={status.environment} />
    </form>
  )
}
