import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
} from 'lucide-react'

import { ALL_ROWS, DEFAULT_PAGE_SIZE } from '@/bridge/rows'
import { Button } from '@/shared/ui/Button'
import { TOOLBAR_CONTROL } from '@/shared/ui/Field'
import { IconButton } from '@/shared/ui/IconButton'

import { pageCount } from './paging'

const numbers = new Intl.NumberFormat('en-US')

interface GridPagerProps {
  page: number
  size: number
  total: number
  /**
   * The total is a floor rather than a count, because the read stopped at a cap. Next then
   * stays alive on the last page, since the caller can go and fetch what is missing.
   */
  partial?: boolean
  loading?: boolean
  onPageChange: (page: number) => void
  onSizeChange: (size: number) => void
}

/**
 * The right-hand side of the grid footer: the walk itself — first, back, the page in force out of
 * how many, forward, last — and how big a step is, written out. Nothing here counts rows; that is the
 * status line's job, so the walk stays a walk. Both grids show it, and neither one cares whether
 * the step is taken on the server or cut out of rows already in memory.
 */
export function GridPager({
  page,
  size,
  total,
  partial = false,
  loading = false,
  onPageChange,
  onSizeChange,
}: GridPagerProps) {
  const last = pageCount(size, total) - 1
  // All is one page by definition, so only a bounded window can be walked past what is held.
  const beyond = partial && size !== ALL_ROWS

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {loading ? <Loader2 size={13} className="mr-1 shrink-0 animate-spin text-accent" /> : null}

      <IconButton
        label="First page"
        icon={<ChevronsLeft size={14} />}
        disabled={page === 0 || loading}
        onClick={() => onPageChange(0)}
      />
      <IconButton
        label="Previous page"
        icon={<ChevronLeft size={14} />}
        disabled={page === 0 || loading}
        onClick={() => onPageChange(page - 1)}
      />

      <PageBox
        page={page}
        last={last}
        // A floor is not a ceiling: a page past a partial total is one the caller can still fetch.
        max={beyond ? Number.MAX_SAFE_INTEGER : last}
        disabled={loading}
        onPageChange={onPageChange}
      />
      {/* How many pages there are, beside the one in force rather than in its tooltip alone. A
          total that is only a floor says so with a `+`, as the status line's count does. */}
      <span className="mr-1 font-mono text-xs text-muted tabular-nums">
        {`/ ${numbers.format(last + 1)}${beyond ? '+' : ''}`}
      </span>

      <IconButton
        label="Next page"
        icon={<ChevronRight size={14} />}
        disabled={loading || (page >= last && !beyond)}
        onClick={() => onPageChange(page + 1)}
      />
      <IconButton
        label="Last page"
        icon={<ChevronsRight size={14} />}
        disabled={loading || page >= last}
        onClick={() => onPageChange(last)}
      />

      <PageSize size={size} total={total} partial={partial} onSizeChange={onSizeChange} />
    </div>
  )
}

interface PageBoxProps {
  page: number
  last: number
  max: number
  disabled: boolean
  onPageChange: (page: number) => void
}

/**
 * The page in force, typed into rather than read off arrows. The draft is separate from the page
 * so that clearing the box does not fight the page the grid is showing, and it is dropped on
 * commit: what is then displayed is the page the caller settled on, which may be a clamped one.
 */
function PageBox({ page, last, max, disabled, onPageChange }: PageBoxProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    const asked = Number(draft)
    setDraft(null)
    if (draft !== null && Number.isInteger(asked) && asked >= 1) {
      onPageChange(Math.min(asked - 1, max))
    }
  }

  return (
    <input
      aria-label="Page"
      title={`Page ${numbers.format(page + 1)} of ${numbers.format(last + 1)}`}
      inputMode="numeric"
      disabled={disabled}
      value={draft ?? String(page + 1)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
        if (event.key === 'Escape') setDraft(null)
      }}
      className={`${TOOLBAR_CONTROL} mx-1 w-12 text-center font-mono`}
    />
  )
}

/** The sizes offered by name. The size in force is offered too where it is none of them. */
const PAGE_SIZES = [50, 100, 500, 1000] as const

/**
 * Past this many rows, or where the total is only a floor, asking for every row is asked twice:
 * it is one press from a read that holds the whole table at once.
 */
const CONFIRM_ALL_ABOVE = 50_000

const CUSTOM = 'custom'

/**
 * How big a step is, **on the footer and in words** — `100 / page` — so the size in force is read
 * without a press. Picking a size applies it; `Custom…` opens a box beside it that applies on
 * `Enter` or on leaving it, never per keystroke, because on a table tab every size is a read of the
 * server and typing `1000` would otherwise be four of them. `All rows…` is set apart by a rule and
 * by its ellipsis: it is a different kind of read rather than a bigger one, and on a large table, or
 * one whose total is a floor, it is confirmed first.
 */
function PageSize({
  size,
  total,
  partial,
  onSizeChange,
}: {
  size: number
  total: number
  partial: boolean
  onSizeChange: (size: number) => void
}) {
  const [custom, setCustom] = useState(false)
  const [draft, setDraft] = useState('')
  const [confirming, setConfirming] = useState(false)

  const sizes = [...new Set<number>([...PAGE_SIZES, ...(size > 0 ? [size] : [])])].sort((a, b) => a - b)

  const pick = (choice: string) => {
    if (choice === CUSTOM) {
      setDraft(String(size > 0 ? size : DEFAULT_PAGE_SIZE))
      setCustom(true)
      return
    }
    const rows = Number(choice)
    if (rows === ALL_ROWS && (partial || total > CONFIRM_ALL_ABOVE)) {
      setConfirming(true)
      return
    }
    onSizeChange(rows)
  }

  const commit = () => {
    const rows = Number(draft)
    setCustom(false)
    if (Number.isInteger(rows) && rows > 0 && rows !== size) onSizeChange(rows)
  }

  return (
    <Popover.Root open={confirming} onOpenChange={setConfirming}>
      <Popover.Anchor asChild>
        <div className="ml-1 flex shrink-0 items-center gap-1">
          {custom ? (
            <input
              type="number"
              min={1}
              aria-label="Rows per page"
              title="Rows per page — Enter to apply, Escape to cancel"
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit()
                if (event.key === 'Escape') setCustom(false)
              }}
              className={`${TOOLBAR_CONTROL} w-20 font-mono`}
            />
          ) : (
            <select
              aria-label="Rows per page"
              title="Rows per page"
              value={String(size)}
              onChange={(event) => pick(event.target.value)}
              className={`${TOOLBAR_CONTROL} font-mono`}
            >
              {sizes.map((rows) => (
                <option key={rows} value={rows}>
                  {`${numbers.format(rows)} / page`}
                </option>
              ))}
              <option value={CUSTOM}>Custom…</option>
              <option disabled>──────────</option>
              <option value={ALL_ROWS}>All rows…</option>
            </select>
          )}
        </div>
      </Popover.Anchor>

      <Popover.Portal>
        <Popover.Content
          side="top"
          align="end"
          sideOffset={6}
          className="z-50 flex w-72 flex-col gap-2.5 rounded-md border border-line-strong bg-elevated p-3 text-sm text-fg shadow-[var(--shadow-overlay)]"
        >
          <p>
            {partial
              ? 'Read every row? The total so far is only a floor.'
              : `Read all ${numbers.format(total)} rows at once?`}
          </p>
          <p className="text-xs text-muted">
            Every row is read and held in one page. On a large table that can take a while and use
            a lot of memory — the read can be stopped while it runs.
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button
              variant="primary"
              autoFocus
              onClick={() => {
                setConfirming(false)
                onSizeChange(ALL_ROWS)
              }}
            >
              Read all rows
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
