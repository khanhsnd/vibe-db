import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'

import { readQuery, type SavedQuery } from './savedQueries'

/**
 * The query tabs the reader closed, newest first, so that closing one is never losing what was typed
 * in it. A query tab **is** its buffer — `stores/savedQueries.ts` says why — and a close is one press
 * on a small cross, which is not the same thing as asking for the text to be thrown away.
 *
 * Only a tab that holds something is kept: an empty buffer has nothing to give back. The list is
 * **bounded** — `ClosedQueries.LIMIT` — because it is a safety net and not an archive, and it is kept
 * in the [preferences file](../../../docs/frontend.md#where-a-preference-is-kept) under
 * `vibe-db.closedQueries`, so a tab closed just before the app was shut is still there next time.
 * See docs/features/closed-tabs.md.
 */

const STORE_KEY = 'vibe-db.closedQueries'

/** A query tab as it was when it was closed, and when that was, in epoch milliseconds. */
export interface ClosedQuery extends SavedQuery {
  closedAt: number
}

/**
 * The list itself, as a value: every change answers a new list and leaves this one alone, which is
 * what a store's state has to be. What a list may hold — how many, in which order, and that the same
 * buffer closed twice is kept once — is decided here and nowhere else.
 */
export class ClosedQueries {
  static readonly LIMIT = 30

  static readonly EMPTY = new ClosedQueries([])

  private constructor(readonly entries: readonly ClosedQuery[]) {}

  /** The list kept in the preferences file, with every entry that no longer reads as a tab dropped. */
  static load(raw: string | null): ClosedQueries {
    if (raw === null) return ClosedQueries.EMPTY
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return ClosedQueries.EMPTY
      const entries = parsed.flatMap((held: unknown) => {
        const closedAt = (held as { closedAt?: unknown } | null)?.closedAt
        return typeof closedAt === 'number' ? readQuery(held).map((query) => ({ ...query, closedAt })) : []
      })
      return new ClosedQueries(entries.slice(0, ClosedQueries.LIMIT))
    } catch {
      return ClosedQueries.EMPTY
    }
  }

  /** Whether a tab is worth keeping at all: one with nothing typed in it has nothing to give back. */
  static keeps(query: SavedQuery): boolean {
    return query.sql.trim() !== ''
  }

  get size(): number {
    return this.entries.length
  }

  /**
   * The list with these tabs in front, the last of them newest — the order they stood in the strip,
   * so that reopening a bulk close one press at a time walks it back from the right. The same text
   * on the same connection closed again replaces the older entry rather than standing beside it.
   */
  add(queries: readonly SavedQuery[], closedAt: number): ClosedQueries {
    let entries = this.entries
    for (const query of queries) {
      if (!ClosedQueries.keeps(query)) continue
      const same = (held: ClosedQuery) => held.profileId === query.profileId && held.sql === query.sql
      entries = [{ ...query, closedAt }, ...entries.filter((held) => !same(held))]
    }
    return entries === this.entries ? this : new ClosedQueries(entries.slice(0, ClosedQueries.LIMIT))
  }

  /** The list without the entry at `at`, which is what reopening or forgetting one leaves. */
  without(at: number): ClosedQueries {
    if (at < 0 || at >= this.entries.length) return this
    return new ClosedQueries(this.entries.filter((_, index) => index !== at))
  }

  serialize(): string {
    return JSON.stringify(this.entries)
  }
}

interface ClosedQueriesState {
  closed: ClosedQueries
  /** Keeps the query tabs being closed — `stores/tabs.ts` calls this as it closes them. */
  remember: (queries: readonly SavedQuery[]) => void
  /** Takes one entry out of the list and answers it, for the caller to open. `null` where none is. */
  take: (at: number) => ClosedQuery | null
  forget: (at: number) => void
  clear: () => void
}

function save(closed: ClosedQueries): { closed: ClosedQueries } {
  if (closed.size === 0) prefs.removeItem(STORE_KEY)
  else prefs.setItem(STORE_KEY, closed.serialize())
  return { closed }
}

export const useClosedQueriesStore = create<ClosedQueriesState>((set, get) => ({
  closed: ClosedQueries.load(prefs.getItem(STORE_KEY)),

  remember: (queries) => {
    const now = get().closed
    const next = now.add(queries, Date.now())
    if (next !== now) set(save(next))
  },

  take: (at) => {
    const now = get().closed
    const entry = now.entries[at] ?? null
    if (entry !== null) set(save(now.without(at)))
    return entry
  },

  forget: (at) => set(save(get().closed.without(at))),

  clear: () => set(save(ClosedQueries.EMPTY)),
}))
