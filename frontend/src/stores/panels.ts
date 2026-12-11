import { create } from 'zustand'

import { prefs } from '@/bridge/prefs'
import type { ShellLayout } from '@/shared/theme/appearance'

/** Which edge of the window the navigation — the tree, and the rail or the hub beside it — sits on. */
export type SidebarSide = 'left' | 'right'
/** Where the Connection Hub's console drawer opens: under the work area, or beside it. */
export type DrawerSide = 'bottom' | 'right'

export interface PanelPlacement {
  sidebar: SidebarSide
  drawer: DrawerSide
}

const DEFAULT_PLACEMENT: PanelPlacement = { sidebar: 'left', drawer: 'bottom' }

const DEFAULTS: Record<ShellLayout, PanelPlacement> = {
  classic: DEFAULT_PLACEMENT,
  rail: DEFAULT_PLACEMENT,
  hub: DEFAULT_PLACEMENT,
}

const PANELS_KEY = 'vibe-db.panels'

function stored(): Record<ShellLayout, PanelPlacement> {
  const raw = prefs.getItem(PANELS_KEY)
  if (raw === null) return DEFAULTS
  try {
    const parsed = JSON.parse(raw) as Partial<Record<ShellLayout, Partial<PanelPlacement>>>
    const read = (layout: ShellLayout): PanelPlacement => {
      const one = parsed[layout] ?? {}
      return {
        sidebar: one.sidebar === 'right' ? 'right' : 'left',
        drawer: one.drawer === 'right' ? 'right' : 'bottom',
      }
    }
    return { classic: read('classic'), rail: read('rail'), hub: read('hub') }
  } catch {
    return DEFAULTS
  }
}

interface PanelsState {
  /**
   * Where each layout puts its panels. It is **per layout**, as each layout's sidebar width is: a
   * reader who wants the tree on the right in Classic has not said where the hub's tiles go.
   */
  placement: Record<ShellLayout, PanelPlacement>
  setSidebar: (layout: ShellLayout, side: SidebarSide) => void
  setDrawer: (layout: ShellLayout, side: DrawerSide) => void
}

function save(placement: Record<ShellLayout, PanelPlacement>) {
  prefs.setItem(PANELS_KEY, JSON.stringify(placement))
  return { placement }
}

export const usePanelsStore = create<PanelsState>((set, get) => ({
  placement: stored(),

  setSidebar: (layout, sidebar) => {
    const now = get().placement
    if (now[layout].sidebar === sidebar) return
    set(save({ ...now, [layout]: { ...now[layout], sidebar } }))
  },

  setDrawer: (layout, drawer) => {
    const now = get().placement
    if (now[layout].drawer === drawer) return
    set(save({ ...now, [layout]: { ...now[layout], drawer } }))
  },
}))

/** Which side of a table tab's grid a docked panel — the Cell Editor, the DDL — sits on. */
export type EditorSide = 'top' | 'bottom' | 'left' | 'right'

function storedSide(key: string, fallback: EditorSide): EditorSide {
  const raw = prefs.getItem(key)
  return raw === 'top' || raw === 'bottom' || raw === 'left' || raw === 'right' ? raw : fallback
}

interface EditorDockState {
  /**
   * One answer for every table tab, as the theme is: where a reader wants the value they are typing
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

/** Where the Cell Editor sits — below the grid until the reader moves it. */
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
