# Window layouts

[← Features and UI behaviour](../features.md)

**Options → General → Layout** arranges the window three ways. The pick applies at once, is kept in
`vibe-db.settings` beside the theme (`stores/settings.ts`), and Options stays open while it is
changed, so the three can be compared in place — the dialog belongs to the window
(`useUIStore.optionsOpen`), not to the bar its gear happens to sit in.

## What a layout may change

**Where a control sits, never what it does.** All three draw the same `Sidebar`, `WorkArea`,
`TransferPanel`, `StatusBar` and `SearchDataBox`, and every button is the callback the command bar
has always been handed (`ShellActions` in `app/layout/shell.ts`) — dead in the same places, for the
same reasons. `App` works out the state once and hands it to whichever shell is chosen; a shell
places it and decides nothing. The theme switch, the open-connection count and the gear are one
component, `WindowControls`, drawn across the end of a bar or down the foot of a rail.

Each shell keeps its own sidebar width (`vibe-db.shell`, `vibe-db.shell.rail`, `vibe-db.shell.hub`),
since a tree beside a rail and a tree beside a hub start at different distances from the edge.
Whether the tree is shown is one fact for all three.

## Classic

The [shell](shell.md) as it has always been: menu bar, command bar of labelled buttons with the
[data search box](shell.md#which-connection-you-are-on) in the middle, the tree on the left. It is the default.
Its tabs say [which connection and environment they are on](shell.md#which-connection-a-tab-is-on)
— a chip, the connection's colour, its name where a title is held twice — over a line naming the
tab in front in full.

## Activity Rail

The menu bar and the command bar folded into **one title bar** — mark, menus and the data search box — and the command bar's actions moved to a 48 px **column of icons** down
the left edge: show/hide the tree, New Connection (the same two-kind menu, opening sideways), New
Query or New Bucket, Backup, then Automation and the History Log, with the theme and Options at the
foot. One strip above the work area instead of two is a screenful of rows more on a laptop. The middle
of the title bar is the [data search box](shell.md#which-connection-you-are-on).

A rail has no room for words, so every icon's name is its tooltip and its accessible label. The tree
button reads as **on** while the tree is shown — the selected surface, full foreground, and an accent
bar against the window's edge — so the state is not carried by colour alone.

## Connection Hub

Every saved connection and store as a **tile** down the left edge (or the right — see
[Moving the panels](#moving-the-panels)): its engine's (or provider's) chip,
its [status dot](connections.md) in the corner, and its border in its
[environment's colour](connections.md#which-environment-a-connection-is-for) — production drawn
heavier. The first tile is *All connections*.

- **Picking a tile narrows the tree to that connection.** It is a view of the one tree, not a second
  one: for a shut connection the tile presses the caret the tree's own row would have — so dialling,
  the password prompt and every menu are the tree's — and an open one that is folded is unfolded the
  same way. A search still searches; it searches what the tile left showing.
- **The heading over the tree** says what it is showing: the connection's name, engine, environment
  and status, or *All connections*.
- **The bar over the work area** carries the [data search box](shell.md#which-connection-you-are-on),
  then **Console**, New Query (or New Bucket) and Backup.
- **A table's views are a strip of their own** under that bar while a table or its design is in
  front: **Data** (*Documents* on a document store), **Structure** and **Diagram**. Each opens the
  tab the tree's own items open — the table, its designer, the namespace's [diagram](diagram.md) —
  so the strip is a shortcut and not a second view. An engine that creates no tables draws no strip.
  A table's DDL is the [table toolbar's](table-tab.md) button, in every layout.
- **`Console`, or ``Ctrl ` ``, opens a [console](console.md) in a drawer under the work area**, on
  the connection in front — the active tab's, or else the tile picked. It is the same `ConsoleView`
  a console tab draws, so what runs there is logged, guarded and confirmed exactly as it is in one;
  the drawer remembers which namespace it was pointed at per connection, and its height is dragged
  and kept like every other divider.
- **The window draws no frame.** It used to be outlined in the environment colour of the connection
  in front; that ran a coloured line round the whole window, title bar included, on every
  connection that named an environment. The environment is still on each tile's border, in the
  heading over the tree and on the [tree row's stripe](connections.md#which-environment-a-connection-is-for).
- **A tile's tooltip leads with the connection's name** — `name · engine · environment · status`,
  the same line the tree's own connection rows give on hover (`connectionSummary`). The chip and the
  dot inside a tile catch no pointer, so a hover anywhere on it is the tile's and never the engine's
  name alone.

## Moving the panels

**The navigation goes to either edge, in all three layouts.** The grip at the end of the tree's
filter bar (a panel icon) does it two ways: **pressed**, it sends the tree to the other edge;
**dragged**, it draws the two halves of the window as drop targets and the tree goes to the one it
is let go over (`Escape` puts a drag back). What the tree sits beside goes with it — the rail in
Activity Rail, the tiles in Connection Hub — so a pressed button's or a chosen tile's accent bar is
drawn against whichever edge that now is, and the New Connection menu opens away from it.

**The Connection Hub's console drawer goes under the work area or beside it**, by the same grip in
the drawer's own header, dragged to the bottom or the right of the window.

Where each panel sits is **per layout** (`stores/panels.ts`, kept as `vibe-db.panels`), as each
layout's sidebar width is. Each side keeps a width of its own (`vibe-db.shell.right`,
`vibe-db.shell.hub.drawer.right`, …), and moving a panel remounts its split, since the order of a
split's panels is fixed when it is drawn. It is pointer events and not HTML drag-and-drop, because
the window's drag-and-drop belongs to the [host's file drop](object-download.md#files-dropped-on-a-bucket). The status bar,
the menu bar and the transfer panel do not move.

## A translucent window

**Options → General → Translucent window** has the desktop show through the window, blurred by the
platform's own backdrop — Acrylic on Windows 11, vibrancy on macOS, a transparent window where a
Linux compositor offers one. **Windows 10 has no backdrop to show**: the host's fallback there draws
nothing, so the window **fades whole** instead — frame, page and text together drawn at the opacity
by the system (`SetLayeredWindowAttributes`), applied at once with no restart (`app.FadesWholeWindow`,
`SystemAPI.SetWindowOpacity`, `bridge/window.ts`). The window is then created opaque, its surfaces
stay solid, and at 100 % it stops being a layered window at all. Everywhere else the rest of this
paragraph holds. Whether a window is see-through is fixed when the host creates it, so
the host reads the setting from `preferences.json` before there is a page (`app.Translucent`) and a
change waits for a restart; Options says so until it has had one. **Opacity** (20–100 %, 85 by
default) is how much of the canvas, the panels and the bars is drawn over it, and applies at once:
it is the `--surface-alpha` the three surface colours are mixed with in `tokens.css`, set by
`applyOpacity`. Menus, dialogs, hovers and selections stay solid, being what is read closest, and
on a window that was not created translucent the slider is disabled and the surfaces are opaque —
let through there, they would show the window's own dark background rather than the desktop.

## Colour and contrast

**Every icon on a bar or the rail carries its kind's colour** — New Connection the database colour,
New Query the routine colour, Backup the view colour, Automation the schema colour, the tree toggle
and the gear the foreground — in all three layouts. A glyph in `muted` grey next to a label in `fg`
was the weakest thing on the bar; the `--kind-*` tokens are all above 3:1 against every bar in both
themes, which is what a non-text mark needs, and the label beside each is still `fg`. Those buttons
are `Button`'s `toolbar` variant: the `subtle` one draws its text `muted`, and a class added on top
cannot be relied on to win.

**The app's mark is `AppMark`**: the database glyph, white and heavier, on `--brand-mark` — a step
deeper than the accent, since white on the dark theme's accent is 3.2:1 and on `--brand-mark` is
better than 5:1 — with a lighter ring (`--brand-mark-ring`) so the tile holds its edge against a dark
bar. The name beside it never wraps.

Every colour is a token from `tokens.css`; nothing here adds one. Text on the new surfaces is `fg` or
`muted` (at least 6.5:1 on every panel and bar, in both themes), never `faint`, which falls under 4.5:1 on the light theme's
bars. The open/saved count in `WindowControls` was moved from `faint` to `muted` for the same reason.
A chosen tile, rail button or layout card is marked by **shape as well as colour** — an accent bar,
a ring, a tick — and a layout card's thumbnail is a miniature of the window it picks.
