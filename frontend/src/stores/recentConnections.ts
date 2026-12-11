import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'

/**
 * Which connections were dialled last, newest first — what the start page draws its cards from. It
 * is a reading preference like a pane's width, kept in the preferences file and nowhere else: it says
 * nothing about a server and goes to none.
 */
const STORE_KEY = 'vibe-db.recentConnections'
const KEEP = 12

interface RecentConnectionsState {
  /** Profile ids, the one dialled most recently first. */
  ids: string[]
  /** Moves a connection to the front, once the server has taken it. */
  touch: (profileId: string) => void
}

function load(): string[] {
  try {
    const parsed: unknown = JSON.parse(prefs.getItem(STORE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export const useRecentConnectionsStore = create<RecentConnectionsState>((set, get) => ({
  ids: load(),
  touch: (profileId) => {
    const ids = [profileId, ...get().ids.filter((id) => id !== profileId)].slice(0, KEEP)
    prefs.setItem(STORE_KEY, JSON.stringify(ids))
    set({ ids })
  },
}))
