import { useCallback, useState } from 'react'
import { create } from 'zustand'

/**
 * What a reader has typed into a tab and not yet saved — a table designer's fields, a definition's
 * buffer — keyed by the tab and by what the value is.
 *
 * It is a store for the reason `gridEdits.ts` is: **only the active tab is mounted**, so a draft held
 * in a component's own state was thrown away by a glance at another tab, and the tab came back
 * re-read from the server with every unsaved change gone. Dropped by `tabs.close`.
 */
interface DraftsState {
  held: Record<string, Record<string, unknown>>
  keep: (tabId: string, field: string, value: unknown) => void
  drop: (tabId: string) => void
}

export const useDraftsStore = create<DraftsState>((set) => ({
  held: {},

  keep: (tabId, field, value) =>
    set((s) => ({ held: { ...s.held, [tabId]: { ...s.held[tabId], [field]: value } } })),

  drop: (tabId) =>
    set((s) => {
      if (!(tabId in s.held)) return s
      const held = { ...s.held }
      delete held[tabId]
      return { held }
    }),
}))

/**
 * `useState`, kept in the tab rather than in the component — see `useDraftsStore`. `initial` is
 * what a tab that has never held this field starts from, and may be a function exactly as
 * `useState`'s may; it is taken once per mount, so a field the reader has not touched yet keeps one
 * identity rather than a new one per render.
 */
export function useTabDraft<T>(
  tabId: string,
  field: string,
  initial: T | (() => T),
): [T, (next: T | ((previous: T) => T)) => void] {
  const [fallback] = useState(initial)
  const held = useDraftsStore((s) => s.held[tabId]?.[field]) as T | undefined
  const keep = useDraftsStore((s) => s.keep)
  const value = held === undefined ? fallback : held

  const set = useCallback(
    (next: T | ((previous: T) => T)) => {
      const stored = useDraftsStore.getState().held[tabId]?.[field] as T | undefined
      const previous = stored === undefined ? fallback : stored
      keep(tabId, field, typeof next === 'function' ? (next as (p: T) => T)(previous) : next)
    },
    [keep, tabId, field, fallback],
  )

  return [value, set]
}
