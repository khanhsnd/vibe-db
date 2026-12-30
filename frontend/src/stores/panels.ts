import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'

/** Which edge of the window the tree sits on. */
export type SidebarSide = 'left' | 'right'

const PANELS_KEY = 'vibe-db.panels'

// The file once held one placement per window arrangement (`{ classic: { sidebar } }`), when there
// were three of them; the Classic one is the reader's answer and is read from there until a save
// writes the plain shape.
function storedSidebar(): SidebarSide {
  const raw = prefs.getItem(PANELS_KEY)
  if (raw === null) return 'left'
  try {
    const parsed = JSON.parse(raw) as { sidebar?: unknown; classic?: { sidebar?: unknown } }
    return (parsed.sidebar ?? parsed.classic?.sidebar) === 'right' ? 'right' : 'left'
  } catch {
    return 'left'
  }
}

interface PanelsState {
  sidebar: SidebarSide
  setSidebar: (side: SidebarSide) => void
}

export const usePanelsStore = create<PanelsState>((set, get) => ({
  sidebar: storedSidebar(),

  setSidebar: (sidebar) => {
    if (get().sidebar === sidebar) return
    prefs.setItem(PANELS_KEY, JSON.stringify({ sidebar }))
    set({ sidebar })
  },
}))

/** The two sections the sidebar is cut into — see `Sidebar`. */
export type SidebarSection = 'connections' | 'history'

const SECTIONS_KEY = 'vibe-db.sidebarSections'

function storedSections(): Record<SidebarSection, boolean> {
  const raw = prefs.getItem(SECTIONS_KEY)
  try {
    const parsed = raw === null ? {} : (JSON.parse(raw) as Partial<Record<SidebarSection, unknown>>)
    return { connections: parsed.connections !== false, history: parsed.history !== false }
  } catch {
    return { connections: true, history: true }
  }
}

interface SidebarSectionsState {
  /** Which sections are unfolded. Both are, until the reader folds one; the answer is kept. */
  open: Record<SidebarSection, boolean>
  toggle: (section: SidebarSection) => void
}

export const useSidebarSectionsStore = create<SidebarSectionsState>((set, get) => ({
  open: storedSections(),

  toggle: (section) => {
    const open = { ...get().open, [section]: !get().open[section] }
    prefs.setItem(SECTIONS_KEY, JSON.stringify(open))
    set({ open })
  },
}))

/** Which side of a grid a docked panel — the Cell Editor, the DDL — sits on. */
export type EditorSide = 'top' | 'bottom' | 'left' | 'right'

function storedSide(key: string, fallback: EditorSide): EditorSide {
  const raw = prefs.getItem(key)
  return raw === 'top' || raw === 'bottom' || raw === 'left' || raw === 'right' ? raw : fallback
}

interface EditorDockState {
  /**
   * One answer for every tab, as the theme is: where a reader wants the value they are typing
   * is a habit of theirs, not a fact of a table.
   */
  side: EditorSide
  setSide: (side: EditorSide) => void
}

function dockStore(key: string, fallback: EditorSide) {
  return create<EditorDockState>((set) => ({
    side: storedSide(key, fallback),
    setSide: (side) => {
      prefs.setItem(key, side)
      set({ side })
    },
  }))
}

/** Where the Cell Editor sits, on a table tab and a query result alike — below the grid until moved. */
export const useEditorDockStore = dockStore('vibe-db.cellEditor', 'bottom')

/**
 * Where the DDL panel sits — right of everything else until the reader moves it. It is a store of
 * its own because the two panels can be open together and each goes where the reader put it.
 */
export const useDdlDockStore = dockStore('vibe-db.ddlPanel', 'right')

/**
 * Where the Record panel sits — right of the grid until the reader moves it. A store of its own for
 * the reason the DDL's is: it can be open beside the Cell Editor, each where the reader put it.
 */
export const useRecordDockStore = dockStore('vibe-db.recordDock', 'right')
