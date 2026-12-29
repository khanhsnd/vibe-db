import { create } from 'zustand'

import { toAppError, type AppError } from '@/bridge/errors'
import { queries, type QueryRequest, type QueryResult } from '@/bridge/query'
import { ALL_ROWS } from '@/bridge/rows'
import { onRowsStreamed } from '@/bridge/tables'
import { longValues } from '@/bridge/values'
import { useTransactionsStore } from '@/stores/transactions'

import { ArrivingRows, type ArrivedSet } from './arrivingRows'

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

type RunRequest = Pick<QueryRequest, 'database' | 'schema' | 'sql' | 'explain'>

/** A run as its strip reports it. It is apart from `runs` because the count moves on a clock. */
interface Arriving {
  startedAt: number
  fetched: number
}

interface QueriesState {
  runs: Record<string, QueryRun>
  /** Run id of the statement in flight per tab, so Stop knows what to cancel. */
  pending: Record<string, string>
  arriving: Record<string, Arriving>

  /**
   * Runs a script and reads every row of what it answers with, the rows arriving while it runs. The
   * first of them are shown at once; the rest join them when the last one is in.
   */
  execute: (tabId: string, sessionId: string, request: RunRequest) => Promise<void>
  /** Replays the statement that produced the rows on screen. */
  rerun: (tabId: string, sessionId: string) => Promise<void>
  cancel: (tabId: string) => void
  discard: (tabId: string) => void
}

export const useQueriesStore = create<QueriesState>((set, get) => ({
  runs: {},
  pending: {},
  arriving: {},

  execute: async (tabId, sessionId, request) => {
    if (get().runs[tabId]?.running) return

    const runId = crypto.randomUUID()
    // The same statement again keeps its old rows up until the new ones are all in: the reader is
    // somewhere in them, and a first batch on its own would send them back to page one.
    const fresh = get().runs[tabId]?.request?.sql !== request.sql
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
      arriving: { ...s.arriving, [tabId]: { startedAt: Date.now(), fetched: 0 } },
    }))

    // A tab closed while this ran has been discarded, and an answer for it would only bring back a
    // run nobody can see — so nothing lands unless this is still the tab's run.
    const current = () => get().pending[tabId] === runId

    /** Puts rows on screen, and lets go of the long values of the ones they replace. */
    const show = (part: Pick<QueryRun, 'running' | 'result' | 'error'>) => {
      const before = get().runs[tabId]?.resultRun ?? ''
      if (before !== runId) longValues.release(before)
      if (part.result === null) longValues.release(runId)
      set((s) => ({
        runs: {
          ...s.runs,
          [tabId]: {
            ...part,
            resultRun: part.result === null ? '' : runId,
            request,
            loadedAt: part.result === null ? null : Date.now(),
          },
        },
      }))
    }

    const arrived = new ArrivingRows()
    const stopListening = onRowsStreamed(runId, {
      columns: (at, columns) => arrived.open(at, columns),
      rows: (batch) => {
        if (!arrived.add(batch) || !fresh || request.explain || !current()) return
        show({ running: true, result: unfinished(arrived.soFar()), error: null })
      },
      counted: (fetched) => {
        if (!current()) return
        set((s) => {
          const run = s.arriving[tabId]
          return run ? { arriving: { ...s.arriving, [tabId]: { ...run, fetched } } } : s
        })
      },
    })

    try {
      const answer = await queries.run(sessionId, {
        ...request,
        maxRows: ALL_ROWS,
        runId,
        shorten: true,
        stream: true,
      })
      if (!current()) {
        longValues.release(runId)
        return
      }
      show({ running: false, result: { ...answer, rows: arrived.rowsOf(answer.set) }, error: null })
    } catch (thrown) {
      if (!current()) {
        longValues.release(runId)
        return
      }
      // Stopping is a choice rather than a failure, so the rows that did arrive are kept.
      const error = toAppError(thrown)
      const kept = error.code === 'QUERY_CANCELLED' ? unfinished(arrived.soFar()) : null
      show({ running: false, result: kept, error: kept === null ? error : null })
    } finally {
      stopListening()
      void useTransactionsStore.getState().sync(sessionId)
      if (current()) {
        set((s) => ({ pending: omit(s.pending, tabId), arriving: omit(s.arriving, tabId) }))
      }
    }
  },

  rerun: async (tabId, sessionId) => {
    const request = get().runs[tabId]?.request
    if (request) await get().execute(tabId, sessionId, request)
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
    set((s) => ({ runs: omit(s.runs, tabId), pending: omit(s.pending, tabId), arriving: omit(s.arriving, tabId) }))
  },
}))

/**
 * A result the server has not finished answering, or was stopped before it did. It names no table —
 * that is part of the answer — so its rows are read and not written to.
 */
function unfinished(arrived: ArrivedSet | null): QueryResult | null {
  if (arrived === null) return null
  return {
    ...arrived,
    rowsAffected: 0,
    truncated: true,
    elapsedMs: 0,
    database: '',
    schema: '',
    table: '',
    statements: [],
    plan: null,
    set: 0,
  }
}

function omit<T>(source: Record<string, T>, key: string): Record<string, T> {
  const next = { ...source }
  delete next[key]
  return next
}
