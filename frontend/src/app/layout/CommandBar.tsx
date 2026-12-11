import { Archive, CalendarClock, PanelLeft, Plus, Terminal } from 'lucide-react'

import { IconButton } from '@/shared/ui/IconButton'
import { Button } from '@/shared/ui/Button'
import { MenuButton } from '@/shared/ui/MenuButton'
import { ICON } from '@/shared/ui/menuIcons'
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import { AppMark } from './AppMark'
import { newConnectionItems } from './newMenu'
import { SearchDataBox } from './SearchDataBox'
import { ConnectionPill } from './ConnectionPill'
import type { StatusInfo } from './status'
import { WindowControls } from './WindowControls'

/**
 * The bar's buttons are `toolbar` buttons — full foreground rather than a subtle button's muted grey —
 * and each glyph wears the colour of what it makes: the `--kind-*` colours the tree and the tab strip
 * use, every one above 3:1 on the bar in both themes, so an action is found by its colour before its
 * word is read.
 */
interface CommandBarProps {
  onNewConnection: () => void
  /**
   * A connection to an **object store**, which is the second kind of thing this app can be pointed
   * at. It is a menu beside the first and not a second button — see `newConnectionItems`.
   */
  onNewStore: () => void
  onNewQuery: () => void
  /**
   * Makes a bucket on the object store the reader is looking at, and `null` everywhere else — which
   * is what **replaces** New Query rather than sitting beside it.
   *
   * They are one slot because they are the same sentence about two kinds of connection: *make me a
   * new place to work*. A bucket has no statements, so a New Query button over one is a button that
   * opens a tab which can never run anything; and a database has no buckets. Drawing both would be
   * drawing one dead control at all times.
   */
  onNewBucket: (() => void) | null
  /**
   * Takes a backup of wherever the reader is. It is `null` — and the button dead — where there is
   * nothing to back up: no live connection, one whose engine has no such thing, or an object store,
   * which has no namespace to back up at all. The bar does not work that out for itself, because
   * which namespace it would be *of* is the shell's answer and not this strip's.
   */
  onBackup: (() => void) | null
  /** Find in Schema from the search box in the middle of the bar — see `ShellActions`. */
  onSearchData: ((text: string) => void) | null
  /**
   * Which connection the tab in front is on, worked out by the shell for the same reason `onBackup`
   * is: it is a fact about the window and not about this strip. The search box names it.
   */
  status: StatusInfo
}

export function CommandBar({
  onNewConnection,
  onNewStore,
  onNewQuery,
  onNewBucket,
  onBackup,
  onSearchData,
  status,
}: CommandBarProps) {
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  // The one action here that is nobody's target: a job names the connection it dials, so this asks
  // the shell for nothing and is never dead — which is why it comes from the store rather than
  // being handed down as the other three are.
  const openAutomation = useTabsStore((s) => s.openAutomation)

  // Three columns rather than one row of controls. The actions and the window controls take
  // their natural width and the search box takes what is left, centred in it — so it can never ride
  // over a button, and a narrow window shortens the box rather than the labels on the buttons.
  return (
    <header className="grid h-11 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-line bg-panel px-2">
      <div className="flex items-center gap-2">
        <IconButton
          label="Toggle sidebar"
          icon={<PanelLeft size={15} className="text-fg" />}
          onClick={toggleSidebar}
        />

        <AppMark />

        <span className="mx-1 h-4 w-px bg-line" />

        {/* The button a reader actually reaches for, so it is where **both** kinds are offered: a
            store reachable only from the sidebar's 24-pixel `+` is a store nobody finds. */}
        <MenuButton items={newConnectionItems(onNewConnection, onNewStore)}>
          <Button variant="toolbar" icon={<Plus size={14} className="text-kind-database" />}>
            New Connection
          </Button>
        </MenuButton>

        {/* One slot, two sentences — see `onNewBucket`. What the reader is looking at decides which,
            so neither is ever drawn dead. */}
        {onNewBucket !== null ? (
          <Button
            variant="toolbar"
            icon={<span className="text-kind-bucket">{ICON.bucket}</span>}
            onClick={onNewBucket}
          >
            New Bucket
          </Button>
        ) : (
          <Button
            variant="toolbar"
            icon={<Terminal size={14} className="text-kind-routine" />}
            onClick={onNewQuery}
          >
            New Query
          </Button>
        )}

        <Button
          variant="toolbar"
          icon={<Archive size={14} className="text-kind-view" />}
          disabled={onBackup === null}
          onClick={() => onBackup?.()}
        >
          Backup
        </Button>

        <Button
          variant="toolbar"
          icon={<CalendarClock size={14} className="text-kind-schema" />}
          onClick={openAutomation}
        >
          Automation
        </Button>
      </div>

      <div className="flex min-w-0 items-center justify-center gap-2">
        <SearchDataBox onSearch={onSearchData} status={status} />
        <ConnectionPill status={status} />
      </div>

      <WindowControls className="justify-end" />
    </header>
  )
}
