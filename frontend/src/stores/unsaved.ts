import { create } from 'zustand'

import { useGridEditsStore, type StagedEdits } from './gridEdits'

/** What the reader asked for that would take their staged changes with it, as the dialog words it. */
export type LosingAction = 'refresh' | 'move' | 'rerun' | 'close' | 'disconnect'

interface Asking {
  action: LosingAction
  /** The grids whose staging would go, and how many changes they hold between them. */
  ids: string[]
  count: number
  proceed: () => void
}

interface UnsavedState {
  asking: Asking | null
  keep: () => void
  /** Drops the staging the question named, then does what was asked. */
  discard: () => void
}

export const useUnsavedStore = create<UnsavedState>((set, get) => ({
  asking: null,

  keep: () => set({ asking: null }),

  discard: () => {
    const { asking } = get()
    if (asking === null) return
    set({ asking: null })
    for (const id of asking.ids) useGridEditsStore.getState().discard(id)
    asking.proceed()
  },
}))

/** How many changes one grid is holding: a cell, an added row and a row marked to go each count one. */
export function changeCount({ cells, drafts, deleted }: StagedEdits): number {
  return Object.keys(cells).length + drafts.length + deleted.size
}

/**
 * The one gate in front of everything that drops staged changes. A pending change names a row number
 * and a new read renumbers the rows, so the loss is by design (`useGridEdits`) — what must not happen
 * is that it is *silent*. Whatever would cause one calls this rather than checking for itself, and
 * with nothing staged it simply goes ahead.
 */
export function guardUnsaved(ids: string[], action: LosingAction, proceed: () => void): void {
  const { staged } = useGridEditsStore.getState()
  const holding = ids.filter((id) => {
    const edits = staged[id]
    return edits !== undefined && changeCount(edits) > 0
  })

  if (holding.length === 0) {
    proceed()
    return
  }

  const count = holding.reduce((sum, id) => {
    const edits = staged[id]
    return edits === undefined ? sum : sum + changeCount(edits)
  }, 0)
  useUnsavedStore.setState({ asking: { action, ids: holding, count, proceed } })
}
