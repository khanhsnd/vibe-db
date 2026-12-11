import type { usePanelRef } from '@/shared/ui/Split'
import type { TreeNode } from '@/features/connections/tree'

import type { SidebarProps } from './Sidebar'
import type { StatusInfo } from './status'

/**
 * What every arrangement of the window is handed by `App`. A layout **places** these and decides
 * nothing: each action is the shell's own callback, `null` where it is dead, exactly as the command
 * bar has always been given them — so switching layout can never change what a button does.
 */
export interface ShellActions {
  onNewConnection: () => void
  onNewStore: () => void
  onNewQuery: () => void
  /** `null` everywhere but an object store — see `CommandBar`'s `onNewBucket`. */
  onNewBucket: (() => void) | null
  /** `null` where there is nothing to back up — see `CommandBar`'s `onBackup`. */
  onBackup: (() => void) | null
  /**
   * Find in Schema on the namespace in front, with `text` already typed and the search already
   * started — the tab and the read the tree's own `Find in Schema…` opens. `null` where there is no
   * live connection with a database in front to search.
   */
  onSearchData: ((text: string) => void) | null
  /** Dials a connection the way its tree row's caret does, and selects it — the start page's cards. */
  onOpenConnection: (profileId: string) => void
}

export interface ShellProps {
  actions: ShellActions
  status: StatusInfo
  /** Everything the object tree is drawn from, handed on to `Sidebar` untouched. */
  sidebar: SidebarProps
  /** Every connection and store, before a search narrows them — what the hub draws a tile for. */
  allRoots: TreeNode[]
  sidebarRef: ReturnType<typeof usePanelRef>
  onSidebarResize: (collapsed: boolean) => void
}

export const SIDEBAR_DEFAULT_WIDTH = 240
export const SIDEBAR_MIN_WIDTH = 180
export const SIDEBAR_MAX_WIDTH = 480
