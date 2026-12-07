import * as api from '@wailsjs/go/app/SystemAPI'

/**
 * What the window remembers between starts — the theme, a pane's size, a diagram's arrangement, a
 * saved query — kept in `preferences.json` in the app's configuration folder rather than in the
 * WebView's storage. See internal/prefs for why.
 *
 * It is a `Storage`, so every reader that used `localStorage` reads it the same way and as
 * synchronously: the whole file is read once by `loadPrefs` before the app is first drawn, reads
 * are answered from memory, and writes are batched and handed to the backend a moment later — a
 * pane being dragged would otherwise be a file write per pixel.
 *
 * Outside the desktop shell (a plain browser during development) there is no backend to keep the
 * file, and it falls back to `localStorage` as it was.
 */

const values = new Map<string, string>()
const pending = new Map<string, string | null>()
let backed = false
let timer: ReturnType<typeof setTimeout> | undefined

const FLUSH_DELAY_MS = 400

function flush() {
  timer = undefined
  if (pending.size === 0) return
  const set: Record<string, string> = {}
  const remove: string[] = []
  for (const [key, value] of pending) {
    if (value === null) remove.push(key)
    else set[key] = value
  }
  pending.clear()
  void api.SavePreferences(set, remove).catch(() => {
    // A failed write leaves the value in memory for this run; the next change tries again with
    // everything it holds rather than only what it changed.
    for (const [key, value] of Object.entries(set)) if (!pending.has(key)) pending.set(key, value)
    for (const key of remove) if (!pending.has(key)) pending.set(key, null)
  })
}

function schedule(key: string, value: string | null) {
  pending.set(key, value)
  if (timer === undefined) timer = setTimeout(flush, FLUSH_DELAY_MS)
}

/**
 * Reads the preferences file, once, before anything reads a preference. The first time it is
 * empty on a machine that has used an older version, what that version kept in `localStorage` is
 * carried over, so an upgrade loses nothing.
 */
export async function loadPrefs(): Promise<void> {
  try {
    const stored = await api.LoadPreferences()
    backed = true
    for (const [key, value] of Object.entries(stored ?? {})) values.set(key, value)

    if (values.size === 0) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key === null) continue
        const value = localStorage.getItem(key)
        if (value === null) continue
        values.set(key, value)
        pending.set(key, value)
      }
      flush()
    }
  } catch {
    backed = false
  }
}

// The last batch is written as the window goes, rather than lost with it.
if (typeof window !== 'undefined') window.addEventListener('beforeunload', flush)

export const prefs: Storage = {
  get length() {
    return backed ? values.size : localStorage.length
  },
  key(index: number) {
    return backed ? ([...values.keys()][index] ?? null) : localStorage.key(index)
  },
  getItem(key: string) {
    return backed ? (values.get(key) ?? null) : localStorage.getItem(key)
  },
  setItem(key: string, value: string) {
    if (!backed) return localStorage.setItem(key, value)
    const text = String(value)
    if (values.get(key) === text) return
    values.set(key, text)
    schedule(key, text)
  },
  removeItem(key: string) {
    if (!backed) return localStorage.removeItem(key)
    if (!values.has(key)) return
    values.delete(key)
    schedule(key, null)
  },
  clear() {
    if (!backed) return localStorage.clear()
    for (const key of values.keys()) schedule(key, null)
    values.clear()
  },
}
