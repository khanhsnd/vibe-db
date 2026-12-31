import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'
import { DEFAULT_PAGE_SIZE } from '@/bridge/rows'
import {
  applyDataFont,
  applyTheme,
  DEFAULT_DATA_FONT,
  type DataFont,
  type Theme,
} from '@/shared/theme/appearance'
import { applyMotion, type Motion } from '@/shared/theme/motion'

/** Every preference the reader can set, which is the whole of what the Options dialog edits. */
export interface Settings {
  theme: Theme
  font: DataFont
  /** Whether the window moves, which is the system's answer until the reader gives one. */
  motion: Motion
  /** Whether an over-long SQL line is wrapped or scrolled to. */
  wordWrap: boolean
  /** How many rows a page holds when a tab opens — a table read and a query result alike. */
  pageSize: number
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  font: DEFAULT_DATA_FONT,
  motion: 'system',
  wordWrap: true,
  pageSize: DEFAULT_PAGE_SIZE,
}

const SETTINGS_KEY = 'vibe-db.settings'
/** The theme had a key of its own before Settings existed; it stands as the default until one is saved. */
const THEME_KEY = 'vibe-db.theme'

function stored(): Settings {
  const legacy: Settings = {
    ...DEFAULT_SETTINGS,
    theme: prefs.getItem(THEME_KEY) === 'light' ? 'light' : DEFAULT_SETTINGS.theme,
  }

  const raw = prefs.getItem(SETTINGS_KEY)
  if (raw === null) return legacy

  try {
    // `translucent` and `opacity` belonged to a translucent window this version no longer has, and
    // `layout` to a choice of three window arrangements where there is now one, and `queryRows` to a
    // cap on what a query read; they are left behind here so the next save drops them.
    const {
      translucent: _translucent,
      opacity: _opacity,
      layout: _layout,
      queryRows: _queryRows,
      ...parsed
    } = JSON.parse(raw) as Partial<Settings> & {
      translucent?: unknown
      opacity?: unknown
      layout?: unknown
      queryRows?: unknown
    }
    return {
      ...legacy,
      ...parsed,
      font: { ...legacy.font, ...parsed.font },
    }
  } catch {
    return legacy
  }
}

/** Saves the settings and puts them in force, which is the only way either ever happens. */
function commit(settings: Settings): Settings {
  prefs.setItem(SETTINGS_KEY, JSON.stringify(settings))
  applyTheme(settings.theme)
  applyDataFont(settings.font)
  applyMotion(settings.motion)
  return settings
}

interface SettingsState {
  settings: Settings
  update: (part: Partial<Settings>) => void
  restoreDefaults: () => void
}

const initial = stored()

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: initial,
  update: (part) => set({ settings: commit({ ...get().settings, ...part }) }),
  restoreDefaults: () => set({ settings: commit(DEFAULT_SETTINGS) }),
}))

applyTheme(useSettingsStore.getState().settings.theme)
applyDataFont(useSettingsStore.getState().settings.font)
applyMotion(useSettingsStore.getState().settings.motion)
