import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'
import { DEFAULT_PAGE_SIZE, DEFAULT_QUERY_ROWS } from '@/bridge/rows'
import {
  applyDataFont,
  applyTheme,
  DEFAULT_DATA_FONT,
  isShellLayout,
  type DataFont,
  type ShellLayout,
  type Theme,
} from '@/shared/theme/appearance'

/** Every preference the reader can set, which is the whole of what the Options dialog edits. */
export interface Settings {
  theme: Theme
  /** How the window is arranged — see `SHELL_LAYOUTS`. It moves controls, never what they do. */
  layout: ShellLayout
  font: DataFont
  /** Whether an over-long SQL line is wrapped or scrolled to. */
  wordWrap: boolean
  /** How many rows a page holds when a tab opens — a table read and a query result alike. */
  pageSize: number
  /** The cap a new query tab starts with. */
  queryRows: number
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  layout: 'classic',
  font: DEFAULT_DATA_FONT,
  wordWrap: true,
  pageSize: DEFAULT_PAGE_SIZE,
  queryRows: DEFAULT_QUERY_ROWS,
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
    // `translucent` and `opacity` belonged to a translucent window this version no longer has; they
    // are left behind here so the next save drops them from the file.
    const { translucent: _translucent, opacity: _opacity, ...parsed } = JSON.parse(raw) as Partial<Settings> & {
      translucent?: unknown
      opacity?: unknown
    }
    return {
      ...legacy,
      ...parsed,
      // A layout this version does not know — a file written by a newer one — falls back rather
      // than leaving the window with no arrangement at all.
      layout: isShellLayout(parsed.layout) ? parsed.layout : legacy.layout,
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
