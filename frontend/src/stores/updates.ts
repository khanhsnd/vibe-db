import { create } from 'zustand'

import { toAppError, type AppError } from '@/bridge/errors'
import { updates, type UpdateInfo } from '@/bridge/update'

/** `failed` is a download that did not arrive; `ready` is one waiting for a restart. */
type UpdatePhase = 'idle' | 'checking' | 'downloading' | 'failed' | 'ready' | 'restarting'

/** How often a window left open asks again. */
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

interface UpdatesState {
  info: UpdateInfo | null
  phase: UpdatePhase
  error: AppError | null

  /** A quiet check is one nobody pressed for, so its failure is not reported. */
  check: (options?: { quiet?: boolean }) => Promise<void>
  /** Downloads the installer on Windows, and opens the release page everywhere else. */
  update: () => Promise<void>
  restart: () => Promise<void>
}

/**
 * Where this copy stands against the published release. It is a store because two places draw it —
 * the button on the command bar and Options → Updates — and a download started in one has to be the
 * download the other shows.
 */
export const useUpdatesStore = create<UpdatesState>((set, get) => ({
  info: null,
  phase: 'idle',
  error: null,

  check: async ({ quiet = false } = {}) => {
    const { phase } = get()
    if (phase !== 'idle' && phase !== 'failed') return
    set({ phase: 'checking', error: null })
    try {
      set({ info: await updates.check(), phase: 'idle' })
    } catch (thrown) {
      set({ phase: 'idle', error: quiet ? null : toAppError(thrown) })
    }
  },

  update: async () => {
    const { info, phase } = get()
    if (!info?.available || (phase !== 'idle' && phase !== 'failed')) return
    if (info.platform !== 'windows') {
      set({ error: null })
      try {
        await updates.openRelease()
      } catch (thrown) {
        set({ error: toAppError(thrown) })
      }
      return
    }
    set({ phase: 'downloading', error: null })
    try {
      await updates.download()
      set({ phase: 'ready' })
    } catch (thrown) {
      set({ phase: 'failed', error: toAppError(thrown) })
    }
  },

  restart: async () => {
    if (get().phase !== 'ready') return
    set({ phase: 'restarting', error: null })
    try {
      // Free when the installer is still there, and fetches it again when something removed it.
      await updates.download()
      await updates.install()
    } catch (thrown) {
      // Declining the elevation prompt lands here too, and the installer is still waiting.
      set({ phase: 'ready', error: toAppError(thrown) })
    }
  },
}))

/** Checks now and then every few hours. Answers what stops it. */
export function watchForUpdates(): () => void {
  const check = () => void useUpdatesStore.getState().check({ quiet: true })
  check()
  const timer = window.setInterval(check, CHECK_EVERY_MS)
  return () => window.clearInterval(timer)
}
