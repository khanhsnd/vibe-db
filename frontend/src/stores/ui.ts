import { create } from 'zustand'

import type { CompareLayout } from '@/features/compare/ComparePanes'

interface UIState {
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  /**
   * What the *splitter* found, which is the other way the sidebar closes: dragging its divider past
   * the width the panel is collapsible below. Without this the button and the panel disagree, and the
   * next press of the button does nothing the reader can see.
   */
  sidebarResized: (collapsed: boolean) => void
  /**
   * Which way round a comparison's two panes sit. It lives here rather than on a tab because it is
   * a preference about *reading* and not a fact about the pair: a reader who works on a wide screen
   * wants every comparison side by side, and picking it once per tab is picking it again and again.
   */
  compareLayout: CompareLayout
  setCompareLayout: (layout: CompareLayout) => void
  /**
   * Whether Options is open. It is the window's rather than the gear's, because the gear lives in a
   * different bar in each layout — and picking a layout in Options must not close Options with it.
   */
  optionsOpen: boolean
  setOptionsOpen: (open: boolean) => void
  /** Whether the Ctrl K palette is up — see `CommandPalette`. */
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  /**
   * Whether the Connection Hub's SQL console drawer is open under the work area. It is the window's
   * rather than a tab's: the drawer follows whichever connection is in front.
   */
  consoleDrawer: boolean
  toggleConsoleDrawer: () => void
}

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  compareLayout: 'columns',
  optionsOpen: false,

  setOptionsOpen: (optionsOpen) => set({ optionsOpen }),
  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  consoleDrawer: false,
  toggleConsoleDrawer: () => set((s) => ({ consoleDrawer: !s.consoleDrawer })),

  setCompareLayout: (compareLayout) => set({ compareLayout }),

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  sidebarResized: (collapsed) =>
    set((s) => (s.sidebarCollapsed === collapsed ? s : { sidebarCollapsed: collapsed })),
}))
