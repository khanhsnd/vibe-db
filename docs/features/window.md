# The window's arrangement

[← Features and UI behaviour](../features.md)

**There is one arrangement**: a menu bar, a command bar of labelled buttons with the
[data search box](shell.md#which-connection-you-are-on) in the middle, the sidebar on the left and
the work area beside it, with the transfer panel and the status bar along the bottom
(`app/layout/ClassicShell.tsx`). Its tabs say
[which connection and environment they are on](shell.md#which-connection-a-tab-is-on) — a chip, the
connection's colour, its name where a title is held twice — over a line naming the tab in front in
full.

There used to be three, picked in Options: this one, an *Activity Rail* that folded both bars into a
column of icons, and a *Connection Hub* of tiles that narrowed the tree to one connection. They were
taken out because three shells were three places every control had to be placed and checked, for a
choice few readers made. A preferences file written while one of the other two was picked opens on
this one; the stored pick is dropped the next time the settings are saved, and a tree moved to the
right in the old Classic stays on the right.

`App` works out the state once and hands it to the shell, which places it and decides nothing: every
button is the callback in `ShellActions` (`app/layout/shell.ts`). The [update button](updates.md#the-update-button),
the theme switch, the open-connection count and the gear are one component, `WindowControls`, drawn across the end of the
command bar.

## The sidebar

**The sidebar is two sections, each folded by its own header**: **Connections**, which is the
[schema tree](schema-tree.md), and **History**, which is the query tabs the reader closed and the
statements that ran — see [closed-tabs.md](closed-tabs.md). The filter bar sits over both and narrows
the tree.

- **With both unfolded they share the height by a divider** the reader drags, the tree taking two
  thirds until it is moved; the split is kept as `vibe-db.sidebar.sections`.
- **Folding one gives the other all of it**, the folded section's header staying where it was — a
  folded History at the foot of the sidebar, a folded Connections at the top.
- Which are folded is kept as `vibe-db.sidebarSections` (`stores/panels.ts`), so the sidebar opens the
  way it was left.

## Moving the panels

**The tree goes to either edge.** The grip at the end of the tree's filter bar (a panel icon) does it
two ways: **pressed**, it sends the tree to the other edge; **dragged**, it draws the two halves of the
window as drop targets and the tree goes to the one it is let go over (`Escape` puts a drag back). The
New Connection menu opens away from whichever edge that is.

Where the tree sits is kept as `vibe-db.panels` (`stores/panels.ts`). Each side keeps a width of its
own (`vibe-db.shell`, `vibe-db.shell.right`), and moving the tree remounts its split, since the order
of a split's panels is fixed when it is drawn. It is pointer events and not HTML drag-and-drop,
because the window's drag-and-drop belongs to the
[host's file drop](object-download.md#files-dropped-on-a-bucket). The status bar, the menu bar and
the transfer panel do not move.

## Colour and contrast

**Every icon on a bar carries its kind's colour** — New Connection the database colour, New Query the
routine colour, Backup the view colour, Automation the schema colour, the tree toggle and the gear the
foreground. A glyph in `muted` grey next to a label in `fg` was the weakest thing on the bar; the
`--kind-*` tokens are all above 3:1 against every bar in both themes, which is what a non-text mark
needs, and the label beside each is still `fg`. Those buttons are `Button`'s `toolbar` variant: the
`subtle` one draws its text `muted`, and a class added on top cannot be relied on to win.

**The title bar follows the app's theme, not the system's.** It is the one strip the host draws, so
`applyTheme` hands it the theme through `bridge/window.ts` each time one is put in force. That is
Windows' alone: on macOS Wails has no such call, and the bar keeps the system's appearance.

**The app's mark is `AppMark`**: the database glyph, white and heavier, on `--brand-mark` — a step
deeper than the accent, since white on the dark theme's accent is 3.2:1 and on `--brand-mark` is
better than 5:1 — with a lighter ring (`--brand-mark-ring`) so the tile holds its edge against a dark
bar. The name beside it never wraps.

Every colour is a token from `tokens.css`; nothing here adds one. Text on the bars is `fg` or `muted`
(at least 6.5:1 on every panel and bar, in both themes), never `faint`, which falls under 4.5:1 on the
light theme's bars. The open/saved count in `WindowControls` is `muted` for the same reason.
