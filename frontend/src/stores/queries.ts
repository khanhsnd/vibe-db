import { create } from 'zustand'

import { toAppError, type AppError } from '@/bridge/errors'
import { queries, type QueryRequest, type QueryResult } from '@/bridge/query'
import { longValues } from '@/bridge/values'
import { useTransactionsStore } from '@/stores/transactions'

export interface QueryRun {
  running: boolean
  result: QueryResult | null
  /** Which run those rows came from, and so whose long values are held for them. */
  resultRun: string
  error: AppError | null
  /** What produced this run, so Refresh replays it instead of whatever the editor now holds. */
  request: RunRequest | null
  /** When the rows on screen landed, so the status line can say how stale they are. */
  loadedAt: number | null
}

/** A stable snapshot for tabs that have not run anything, so selectors stay referentially equal. */
export const IDLE_RUN: QueryRun = {
  running: false,
  result: null,
  resultRun: '',
  error: null,
  request: null,
  loadedAt: null,
}

type RunRequest = Omit<QueryRequest, 'runId'>

interface QueriesState {
  runs: Record<string, QueryRun>
  /** Run id of the statement in flight per tab, so Stop knows what to cancel. */
  pending: Record<string, string>

  execute: (tabId: string, sessionId: string, request: RunRequest) => Promise<void>
  /**
   * Replays the statement that produced the rows on screen. `maxRows` overrides what it asked
   * for, which is how the pager reaches rows the first read stopped short of.
   */
  rerun: (tabId: string, sessionId: string, maxRows?: number) => Promise<void>
  cancel: (tabId: string) => void
  discard: (tabId: string) => void
}

export const useQueriesStore = create<QueriesState>((set, get) => ({
  runs: {},
  pending: {},

  execute: async (tabId, sessionId, request) => {
    if (get().runs[tabId]?.running) return

    const runId = crypto.randomUUID()
    set((s) => ({
      runs: {
        ...s.runs,
        // The previous rows stay on screen until the new ones land, and so does their age.
        [tabId]: {
          running: true,
          result: s.runs[tabId]?.result ?? null,
          resultRun: s.runs[tabId]?.resultRun ?? '',
          error: null,
          request,
          loadedAt: s.runs[tabId]?.loadedAt ?? null,
        },
      },
      pending: { ...s.pending, [tabId]: runId },
    }))

    // A tab closed while this ran has been discarded, and an answer for it would only bring back a
    // run nobody can see — so nothing lands unless this is still the tab's run.
    const current = () => get().pending[tabId] === runId

    try {
      const result = await queries.run(sessionId, { ...request, runId, shorten: true })
      if (!current()) {
        longValues.release(runId)
        return
      }
      longValues.release(get().runs[tabId]?.resultRun ?? '')
      set((s) => ({
        runs: {
          ...s.runs,
          [tabId]: {
            running: false,
            result,
            resultRun: runId,
            error: null,
            request,
            loadedAt: Date.now(),
          },
        },
      }))
    } catch (thrown) {
      if (!current()) return
      longValues.release(get().runs[tabId]?.resultRun ?? '')
      set((s) => ({
        runs: {
          ...s.runs,
          [tabId]: {
            running: false,
            result: null,
            resultRun: '',
            error: toAppError(thrown),
            request,
            loadedAt: null,
          },
        },
      }))
    } finally {
      void useTransactionsStore.getState().sync(sessionId)
      if (current()) set((s) => ({ pending: omit(s.pending, tabId) }))
    }
  },

  rerun: async (tabId, sessionId, maxRows) => {
    const request = get().runs[tabId]?.request
    if (!request) return

    await get().execute(tabId, sessionId, maxRows === undefined ? request : { ...request, maxRows })
  },

  cancel: (tabId) => {
    const runId = get().pending[tabId]
    if (runId) void queries.cancel(runId)
  },

  // Closing a tab stops what it was running: the Stop button goes with the tab, and a statement
  // nobody can see any more would otherwise go on holding its locks on the server.
  discard: (tabId) => {
    const runId = get().pending[tabId]
    if (runId) void queries.cancel(runId)
    longValues.release(get().runs[tabId]?.resultRun ?? '')
    set((s) => ({ runs: omit(s.runs, tabId), pending: omit(s.pending, tabId) }))
  },
}))

function omit<T>(source: Record<string, T>, key: string): Record<string, T> {
  const next = { ...source }
  delete next[key]
  return next
}
