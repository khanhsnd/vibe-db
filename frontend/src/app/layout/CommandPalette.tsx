import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as RadixDialog from '@radix-ui/react-dialog'
import {
  Archive,
  CalendarClock,
  CornerDownLeft,
  LayoutTemplate,
  Moon,
  PanelLeft,
  Plus,
  ScrollText,
  Search,
  Settings,
  Sun,
  Table2,
  Terminal,
} from 'lucide-react'

import { hasRows, type TreeNode } from '@/features/connections/tree'
import { cn } from '@/lib/cn'
import { SHELL_LAYOUTS } from '@/shared/theme/appearance'
import { ICON } from '@/shared/ui/menuIcons'
import { useTheme } from '@/shared/theme/useTheme'
import { useSettingsStore } from '@/stores/settings'
import { useTabsStore } from '@/stores/tabs'
import { useUIStore } from '@/stores/ui'

import type { ShellActions } from './shell'
import { KINDS } from './TabBar'

/** How many matches are drawn. Past this a reader types another letter rather than scrolls. */
const SHOWN = 50

interface Entry {
  id: string
  group: 'Actions' | 'Open tabs' | 'Tables' | 'Layout'
  label: string
  /** Where it is, drawn after the label and searched with it — a table's connection and schema. */
  hint?: string
  icon: ReactNode
  run: () => void
}

/**
 * **Ctrl K** — one box that reaches every action on the bars, every open tab and every table the tree
 * has already read, by typing part of its name. It is a way *to* those things and nothing of its own:
 * each entry calls the callback its button calls (`ShellActions`), activates the tab the strip would,
 * or opens a table exactly as a double-click on its row in the tree does. Only names already read are
 * offered — it asks no server anything, as the tree's own filter does not.
 */
export function CommandPalette({
  actions,
  roots,
  onActivateNode,
}: {
  actions: ShellActions
  roots: TreeNode[]
  onActivateNode: (node: TreeNode) => void
}) {
  const open = useUIStore((s) => s.paletteOpen)
  const setOpen = useUIStore((s) => s.setPaletteOpen)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  // A fresh box each time it opens: what was typed last time was a different errand.
  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
    }
  }, [open])

  const entries = useEntries(actions, roots, onActivateNode, open)

  const matches = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter((word) => word !== '')
    const found =
      words.length === 0
        ? entries.filter((entry) => entry.group !== 'Tables')
        : entries.filter((entry) => {
            const text = `${entry.label} ${entry.hint ?? ''} ${entry.group}`.toLowerCase()
            return words.every((word) => text.includes(word))
          })
    return found.slice(0, SHOWN)
  }, [entries, query])

  const pick = (entry: Entry | undefined) => {
    if (!entry) return
    setOpen(false)
    entry.run()
  }

  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({
      block: 'nearest',
    })
  }, [active])

  return (
    <RadixDialog.Root open={open} onOpenChange={setOpen}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed top-[14vh] left-1/2 z-50 flex max-h-[70vh] w-[36rem] max-w-[94vw] -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-line-strong bg-elevated shadow-[var(--shadow-overlay)]"
        >
          <RadixDialog.Title className="sr-only">Command palette</RadixDialog.Title>

          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3">
            <Search size={15} aria-hidden className="shrink-0 text-accent" />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActive((at) => Math.min(matches.length - 1, at + 1))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActive((at) => Math.max(0, at - 1))
                } else if (event.key === 'Enter') {
                  event.preventDefault()
                  pick(matches[active])
                }
              }}
              placeholder="Type a command, a tab or a table…"
              aria-label="Search commands, tabs and tables"
              role="combobox"
              aria-expanded
              aria-controls="command-palette-list"
              aria-activedescendant={matches[active] ? `palette-${matches[active].id}` : undefined}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-muted"
            />
            <kbd className="shrink-0 rounded border border-line-strong px-1.5 font-mono text-2xs text-muted">
              Esc
            </kbd>
          </div>

          <div
            ref={list}
            id="command-palette-list"
            role="listbox"
            aria-label="Matches"
            className="min-h-0 flex-1 overflow-y-auto py-1"
          >
            {matches.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted">
                Nothing matches. Only tables the tree has already read are searched.
              </p>
            ) : (
              matches.map((entry, at) => {
                const heading = at === 0 || matches[at - 1]?.group !== entry.group
                return (
                  <div key={entry.id}>
                    {heading ? (
                      <div className="px-3 pt-2 pb-1 text-2xs font-medium tracking-wide text-muted uppercase">
                        {entry.group}
                      </div>
                    ) : null}
                    <div
                      id={`palette-${entry.id}`}
                      role="option"
                      aria-selected={at === active}
                      data-index={at}
                      onMouseMove={() => setActive(at)}
                      onClick={() => pick(entry)}
                      className={cn(
                        'mx-1 flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-sm',
                        at === active ? 'bg-selected text-fg' : 'text-fg',
                      )}
                    >
                      <span className="grid w-4 shrink-0 place-items-center">{entry.icon}</span>
                      <span className="truncate">{entry.label}</span>
                      {entry.hint ? (
                        <span className="min-w-0 truncate font-mono text-2xs text-muted">
                          {entry.hint}
                        </span>
                      ) : null}
                      {at === active ? (
                        <CornerDownLeft size={13} aria-hidden className="ml-auto shrink-0 text-muted" />
                      ) : null}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}

/** Everything the palette can reach, gathered only while it is open. */
function useEntries(
  actions: ShellActions,
  roots: TreeNode[],
  onActivateNode: (node: TreeNode) => void,
  open: boolean,
): Entry[] {
  const tabs = useTabsStore((s) => s.tabs)
  const activate = useTabsStore((s) => s.activate)
  const openAutomation = useTabsStore((s) => s.openAutomation)
  const openLog = useTabsStore((s) => s.openLog)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const setOptionsOpen = useUIStore((s) => s.setOptionsOpen)
  const layout = useSettingsStore((s) => s.settings.layout)
  const update = useSettingsStore((s) => s.update)
  const { theme, toggleTheme } = useTheme()

  return useMemo(() => {
    if (!open) return []

    const list: Entry[] = [
      {
        id: 'new-connection',
        group: 'Actions',
        label: 'New Connection…',
        icon: <Plus size={14} className="text-kind-database" />,
        run: actions.onNewConnection,
      },
      {
        id: 'new-store',
        group: 'Actions',
        label: 'New Object Store…',
        icon: <span className="text-kind-bucket">{ICON.bucket}</span>,
        run: actions.onNewStore,
      },
      actions.onNewBucket !== null
        ? {
            id: 'new-bucket',
            group: 'Actions',
            label: 'New Bucket…',
            icon: <span className="text-kind-bucket">{ICON.bucket}</span>,
            run: actions.onNewBucket,
          }
        : {
            id: 'new-query',
            group: 'Actions',
            label: 'New Query',
            icon: <Terminal size={14} className="text-kind-routine" />,
            run: actions.onNewQuery,
          },
      ...(actions.onBackup !== null
        ? [
            {
              id: 'backup',
              group: 'Actions' as const,
              label: 'Backup…',
              icon: <Archive size={14} className="text-kind-view" />,
              run: actions.onBackup,
            },
          ]
        : []),
      {
        id: 'automation',
        group: 'Actions',
        label: 'Automation',
        icon: <CalendarClock size={14} className="text-kind-schema" />,
        run: openAutomation,
      },
      {
        id: 'log',
        group: 'Actions',
        label: 'History Log',
        icon: <ScrollText size={14} className="text-kind-account" />,
        run: openLog,
      },
      {
        id: 'sidebar',
        group: 'Actions',
        label: 'Show or Hide the Object Tree',
        icon: <PanelLeft size={14} className="text-kind-table" />,
        run: toggleSidebar,
      },
      {
        id: 'theme',
        group: 'Actions',
        label: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        icon:
          theme === 'dark' ? (
            <Sun size={14} className="text-kind-trigger" />
          ) : (
            <Moon size={14} className="text-kind-schema" />
          ),
        run: toggleTheme,
      },
      {
        id: 'options',
        group: 'Actions',
        label: 'Options…',
        icon: <Settings size={14} className="text-fg" />,
        run: () => setOptionsOpen(true),
      },
    ]

    for (const tab of tabs) {
      const { icon: Icon, tint } = KINDS[tab.kind]
      list.push({
        id: `tab:${tab.id}`,
        group: 'Open tabs',
        label: tab.title,
        hint: KINDS[tab.kind].label,
        icon: <Icon size={14} className={tint} />,
        run: () => activate(tab.id),
      })
    }

    for (const one of SHELL_LAYOUTS) {
      if (one.id === layout) continue
      list.push({
        id: `layout:${one.id}`,
        group: 'Layout',
        label: `Layout: ${one.label}`,
        icon: <LayoutTemplate size={14} className="text-accent" />,
        run: () => update({ layout: one.id }),
      })
    }

    for (const root of roots) {
      walk(root, root.label, (node, where) => {
        list.push({
          id: `node:${node.id}`,
          group: 'Tables',
          label: node.label,
          hint: where,
          icon: <Table2 size={14} className="text-kind-table" />,
          run: () => onActivateNode(node),
        })
      })
    }

    return list
  }, [
    open,
    actions,
    tabs,
    activate,
    openAutomation,
    openLog,
    toggleSidebar,
    setOptionsOpen,
    theme,
    toggleTheme,
    layout,
    update,
    roots,
    onActivateNode,
  ])
}

/** Every node with rows the tree already holds, with the path of names that leads to it. */
function walk(node: TreeNode, where: string, visit: (node: TreeNode, where: string) => void) {
  for (const child of node.children ?? []) {
    if (hasRows(child)) visit(child, where)
    // A table's own folders hold fields and indexes, never another table.
    else if (child.table === undefined) {
      const named = child.kind === 'database' || child.kind === 'schema'
      walk(child, named ? `${where} · ${child.label}` : where, visit)
    }
  }
}
