import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'
import { DEFAULT_PAGE_SIZE, DEFAULT_QUERY_ROWS } from '@/bridge/rows'
import { setWindowOpacity, windowFadesWhole } from '@/bridge/window'
import {
  applyDataFont,
  applyOpacity,
  applyTheme,
  DEFAULT_DATA_FONT,
  DEFAULT_OPACITY,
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
  /**
   * Whether the window is see-through. Where it is a backdrop the host reads it before there is a
   * page (`app.Translucent`), so a change takes a restart — see `STARTED_TRANSLUCENT`; where the
   * window fades whole (`fadesWhole`) it applies at once.
   */
  translucent: boolean
  /** How opaque the surfaces — or the whole window — are while it is, in percent; applied at once. */
  opacity: number
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  layout: 'classic',
  font: DEFAULT_DATA_FONT,
  wordWrap: true,
  pageSize: DEFAULT_PAGE_SIZE,
  queryRows: DEFAULT_QUERY_ROWS,
  translucent: false,
  opacity: DEFAULT_OPACITY,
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
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      ...legacy,
      ...parsed,
      // A layout this version does not know — a file written by a newer one — falls back rather
      // than leaving the window with no arrangement at all.
      layout: isShellLayout(parsed.layout) ? parsed.layout : legacy.layout,
      font: { ...legacy.font, ...parsed.font },
      translucent: parsed.translucent === true,
      opacity: typeof parsed.opacity === 'number' ? parsed.opacity : legacy.opacity,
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
  applyWindow(settings, useSettingsStore.getState().fadesWhole)
  return settings
}

/**
 * Puts the window's translucency in force, one of two ways. Where it fades whole the surfaces stay
 * solid and the host draws the window at the opacity; everywhere else the surfaces let the backdrop
 * through, on a window created translucent.
 */
function applyWindow(settings: Settings, fadesWhole: boolean) {
  if (fadesWhole) {
    applyOpacity(false, false, 100)
    void setWindowOpacity(settings.translucent ? settings.opacity : 100)
  } else {
    applyOpacity(STARTED_TRANSLUCENT, settings.translucent, settings.opacity)
  }
}

interface SettingsState {
  settings: Settings
  /**
   * Whether a translucent window is the whole window faded (Windows 10) rather than a backdrop —
   * the host's answer, false until it has given one. See `bridge/window.ts`.
   */
  fadesWhole: boolean
  update: (part: Partial<Settings>) => void
  restoreDefaults: () => void
}

const initial = stored()

/**
 * What the window was created as, which is what the settings said when this page loaded — the host
 * read the same file a moment before. A change to `translucent` is kept but waits for a restart.
 */
export const STARTED_TRANSLUCENT = initial.translucent

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: initial,
  fadesWhole: false,

  update: (part) => set({ settings: commit({ ...get().settings, ...part }) }),
  restoreDefaults: () => set({ settings: commit(DEFAULT_SETTINGS) }),
}))

applyTheme(useSettingsStore.getState().settings.theme)
applyDataFont(useSettingsStore.getState().settings.font)
applyWindow(initial, false)

void windowFadesWhole().then((fadesWhole) => {
  if (!fadesWhole) return
  useSettingsStore.setState({ fadesWhole })
  applyWindow(useSettingsStore.getState().settings, true)
})
