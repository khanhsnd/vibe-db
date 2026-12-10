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

## Activity Rail

The menu bar and the command bar folded into **one title bar** — mark, menus and the two search boxes — and the command bar's actions moved to a 48 px **column of icons** down
the left edge: show/hide the tree, New Connection (the same two-kind menu, opening sideways), New
Query or New Bucket, Backup, then Automation and the History Log, with the theme and Options at the
foot. One strip above the work area instead of two is a screenful of rows more on a laptop. The middle
of the title bar is a search box for the [command palette](command-palette.md), with the
[data search box](shell.md#which-connection-you-are-on) to its right; the data box wears the
database colour's text-search glyph rather than the accent's magnifier, so the two read as two
different searches.

A rail has no room for words, so every icon's name is its tooltip and its accessible label. The tree
button reads as **on** while the tree is shown — the selected surface, full foreground, and an accent
bar against the window's edge — so the state is not carried by colour alone.

## Connection Hub

Every saved connection and store as a **tile** down the left edge: its engine's (or provider's) chip,
its [status dot](connections.md) in the corner, and its border in its
[environment's colour](connections.md#which-environment-a-connection-is-for) — production drawn
heavier. The first tile is *All connections*.

- **Picking a tile narrows the tree to that connection.** It is a view of the one tree, not a second
  one: for a shut connection the tile presses the caret the tree's own row would have — so dialling,
  the password prompt and every menu are the tree's — and an open one that is folded is unfolded the
  same way. A search still searches; it searches what the tile left showing.
- **The heading over the tree** says what it is showing: the connection's name, engine, environment
  and status, or *All connections*.
- **The bar over the work area** carries the [data search box](shell.md#which-connection-you-are-on), then the
  [palette](command-palette.md)'s search box, **Console**, New Query (or New Bucket) and Backup.
- **A table's views are a strip of their own** under that bar while a table or its design is in
  front: **Data** (*Documents* on a document store), **Structure**, **Diagram** and **DDL**. The
  first three open the tab the tree's own items open — the table, its designer, the namespace's
  [diagram](diagram.md) — so the strip is a shortcut and not a second view. **DDL** is a dialog of
  the statements that create the table, read through `CreateStatements` — the read a dump's structure half and a
  [DDL comparison](compare.md) already make — and shown exactly as the server spelled them; it copies
  them or opens them in a query tab, and runs nothing. An engine that creates no tables draws no
  strip.
- **`Console`, or ``Ctrl ` ``, opens a [console](console.md) in a drawer under the work area**, on
  the connection in front — the active tab's, or else the tile picked. It is the same `ConsoleView`
  a console tab draws, so what runs there is logged, guarded and confirmed exactly as it is in one;
  the drawer remembers which namespace it was pointed at per connection, and its height is dragged
  and kept like every other divider.
- **The window is outlined in the environment colour of the connection in front** — the one mark on
  screen too large to overlook. A connection that names no environment draws no frame. The frame is
  drawn over everything and catches no pointer, so no pane can paint over it.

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
