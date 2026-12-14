# The window shell

[← Features and UI behaviour](../features.md)

## The menu bar

The strip above the command bar carries `File`, `Edit`, `View`, `Favorites`, `Tools`, `Window` and
`Help`. **Only `Tools` and `Window` do anything yet** — the other five are names in the place a
reader of a desktop client looks for them, and nothing behind them. Items are `MenuItem`s drawn by
`MenuButton`, the same object the tree's right-click menu is built from, so an action offered both
ways stays one object, and a menu given no items draws its name alone.

- **`Tools` opens the History Log and Automation** — the second also has a button on the command
  bar, and neither is asked for from the tree: each belongs to the window rather than to a
  connection, so there is no node either could hang off. What they show is [features/log.md](log.md) and
  [features/automation.md](automation.md) — the first everything this window has run, the second
  every job waiting on a clock, on whichever connection it names.
- **`Window` lists every open tab**, in the order the strip draws them, and picking one is exactly
  what clicking it in the strip is. It is the one place that names all of them at once: the strip
  truncates each title and scrolls the moment it holds more tabs than it can draw. Each row wears
  its tab's kind glyph in the tree's colour for that kind, and says **where** the tab is —
  `users — shop.public · Local MySQL` — because a strip has room for the title alone and two tabs
  called `users` on two servers read there as one tab. **The tab in front wears a tick** in place of
  its glyph, which is the one fact the strip stops telling the reader once it has scrolled. With
  nothing open the menu says `No open tabs` rather than opening empty.

## Which connection you are on

**The middle of the command bar is a search box — `Search data…` — and it says which connection it
would search.** Typed into and sent with `Enter`, it is [Find in Schema](search.md) on the namespace
in front: it opens the tab the tree's own `Find in Schema…` opens (or reveals the one already open
there), puts the text in it, and presses its **Find**, with that tab's `Look In`, mode and case as
they stand. The read is the tab's own, so there is no second way of searching. `Esc` clears the box.

Beside the text, small, it names **where**: the status dot, the connection's name and the namespace
the tab in front is pointed at, a lock where the session is read-only, and the
[environment's badge](connections.md#which-environment-a-connection-is-for). The host it reached, and
why it did not, are on [the bar along the bottom](#the-bar-along-the-bottom) — the box has no room for
an address, and a production server is not something a reader should learn about from a result.

**Beside the box, a pill says in words whether that connection is open** — `Connected` in the
success colour, `Connecting…` in the warning one, `Failed to connect` in the danger one and
`Not connected` muted, each with its glyph (`ConnectionPill`). It reads the same `status` the box's
dot does, so the two cannot disagree, and it sits on the top bar of all three layouts. Its hover
names the connection and, for a failed dial, why. `Connected` is checked rather than remembered — see
[liveness.md](liveness.md). A failure with no connection in front is not a
connection's, so the pill says `Not connected` and the bottom bar carries the failure.

- **It searches the tab in front**, not whichever session happens to be first — and where no tab is
  open, the row selected in the tree, falling back to whichever connection is open. Naming an
  arbitrary session would search one server while the grid under it drew another's rows.
- **It is dead, and says why, where there is nothing to search**: no live connection, no database in
  front, or an [object store](object-storage.md), which has no rows — a bucket has its own search. A
  dead box is drawn on the panel's surface rather than faded, so its placeholder stays readable.
- **`New Connection` on the bar is a menu of the two kinds**, and so is the sidebar's `+` — see
  [where a store is asked for](object-storage.md#where-it-is-asked-for). Both build from one list, so
  a fourth surface offering them is a call and not a fourth spelling.
- **`New Query` becomes `New Bucket` while the reader is looking at an object store**, in the same
  slot rather than beside it. They are the same sentence about two kinds of connection — *make me a
  new place to work* — and a bucket has no statements, so a New Query button over one would open a tab
  that could never run anything. Drawing both would mean one dead control at all times. **Backup goes
  dead there too**, a store having no namespace to back up: the alternative is a live button that
  quietly backs up whichever database happened to be open.
- **It stays in the middle** as the actions on either side come and go: the actions and the window
  controls take their natural width and the box takes what is left, so a narrow window shortens the
  box — the connection's name truncates first — rather than the labels on the buttons.

## The bar along the bottom

**It opens with the host the connection in front reached** — or, where dialling it failed, why, in
the danger colour — then what that connection has **cost**: the version of the server that
answered, how many rows the last read came to, how long it took, and at the right-hand end how many
connections are open at all — what the app is *holding* rather than what this tab is, so the two are
never told apart by position alone.

**It is also where a failure nothing was waiting on is said.** A rejection a *dialog* asked for is
answered in that dialog and never here; the bar is for the ones asked for from a menu, which has
nowhere to put one — a refresh that could not read, a dump that could not be written. There is one
slot, so it holds the last outcome: an action that succeeds takes the previous failure down with it.
While nothing is connected the failure to connect is the first fact instead, where the host would
be.

## Every divider in the window is dragged

There are five, and they behave alike: **the sidebar against the work area**, **the editor against
the output panel** in a query tab, in a table tab **the column list against the grid**, and **the
grid against the cell editor** wherever there is one — a table tab and a query result both. Each is
the one-pixel line between the two panels, and it goes
`--accent` while the pointer is over it or holding it. The pointer is caught within ten pixels of the
line, so the target is a good deal wider than the line looks.

- **Double-clicking a divider puts it back where it opened**, which is the way out of a drag that
  went too far without hunting for the size that was there before.
- **A divider takes the keyboard**: `Tab` reaches it, the arrow keys across its orientation move it,
  and `Home` / `End` take it to either end.
- **Dragging the sidebar's divider past its minimum closes the sidebar**, which is the same thing the
  command bar's toggle does — and the toggle is told, so the next press opens it rather than being the
  press that appears to do nothing.

**A layout is remembered per window and per combination of panels**, in the [preferences file](../frontend.md#where-a-preference-is-kept), and only when
a *reader* moved it: a panel opening or the window being resized is not a new preference. Every
divider is bounded so a drag cannot leave a panel too small to read what is in it — the cell editor
stops at its own chrome plus a line of value, the column list at 420 px, and the grid keeps three
quarters of the height whatever the editor under it is given.

Column widths inside a grid are dragged too, and are the grid's own business —
see [grid.md](../grid.md).

## Tabs

**Every tab says in full what it is showing when the pointer rests on it**: what kind of thing and
its name, then `Database:`, `Connection:` and `Server:` as `user@host:port`. The strip truncates to a
name at 220 px, and two tabs called `users` on two connections are otherwise the same tab — the
tooltip is where that is settled. It is lines rather than a sentence because a reader is looking for
one of those facts, not reading prose, and it is the platform's own tooltip rather than a component,
which is what makes it appear over a tab the pointer merely passes.

### Which connection a tab is on

**A tab says where it is without a hover**, because two
`users` tabs a 2 px stripe apart were being read as one — and the one edited was production's. Three
marks, each drawn only where it says something (`TabBar`'s `identity`, `TabContext`):

- **The environment's chip** before the glyph — `DEV`, `STG`, `PROD`, the short form of the
  [badge](connections.md#which-environment-a-connection-is-for), filled for production alone. The
  stripe stays beside it. A connection naming no environment draws no chip.
- **The connection's [colour](connections.md#marking-a-connection-with-a-colour)**, washed over
  the tab exactly as it is over the connection's row in the tree — behind the text, so hovering and
  the tab in front read through it. It is the tab alone: the line under the strip and the grid are
  never washed in it.
- **The connection's name, where a title is held on more than one connection** — `users shop ·
  local` beside `users shop · prod-eu`. A strip naming every tab's connection would be twice as long
  to say what the chip and the colour already say of the rest, so a title held by one connection
  keeps its namespace instead. Where the name is drawn, the title keeps its width and the name gives
  way, and the namespace is left to the tooltip and to the line below.

**Under the strip is one line saying in full where the tab in front is**: the environment written
out, then `connection › user@host:port › namespace › table`, washed in the environment's colour with
a rule in it at full strength underneath, and `Read-only` with its lock where the session is. It is
the line the eye crosses between the tabs and the grid. It says what *is* and promises nothing about
what will be confirmed — that is the Go side's answer per statement, and a sentence here would be a
second copy of the rule. A tab on no connection (the History Log, Automation) draws no line.

**Only the tab in front is mounted**, so anything a tab is holding in component state is taken down
with it the moment the reader looks at another one. What each kind of tab keeps across that is
therefore a deliberate list, kept in a store under the tab's id and dropped when the tab closes:

- A **table tab** keeps *what was asked of it* (`stores/tableViews.ts`): the panels open — Cell
  Editor, Column, Filter & Sort — the columns hidden, the page and its size, the order and the
  conditions. It keeps **the answer** too (`stores/tableRows.ts`), and the changes staged against it
  (`stores/gridEdits.ts`): coming back to a tab reads nothing, because the read that would have
  replaced those rows would have taken the row the reader had added and not yet applied with them.
  What reads again is a changed question or the footer's own `↻` — see
  [features/table-tab.md](table-tab.md). The column *order* is remembered against the table itself
  and outlives the tab entirely.
- A **query tab** keeps its rows the same way (`stores/queries.ts`), because a statement cannot be
  re-run behind the reader's back: it may write, and it may be expensive. Its un-applied edits are
  kept beside them, in the same `stores/gridEdits.ts` a table tab uses, one grid's staging being one
  thing wherever the grid is drawn. It is also the one kind that outlives the *app* closing, buffer
  and all — see [features/query-tab.md](query-tab.md#the-tabs-are-still-there-next-time).
- A **compare tab** keeps only *which half* it was showing — its two tables and its mode are the
  tab itself. The diff is read again on the way back: nothing there is the reader's to lose, and a
  comparison that had gone stale would be worse than the second read that replaces it.
- A **Find in Schema tab** keeps its hits (`stores/searches.ts`), for the reason a query tab keeps its
  rows: a search of a whole schema is far too long a read to lose by looking at another tab. What was
  *asked* — the text, `Look In`, `Search Mode`, the box — is the tab itself, exactly as a query tab's
  SQL is, and so is where it is pointed.
- The **History Log** keeps both its lines and its switches (`stores/log.ts`), which no other tab
  does: it is one log for the whole window rather than one per tab, and re-reading it on the way
  back would lose the place the reader had scrolled to. See
  [features/log.md](log.md#how-it-is-kept).
- A **bucket tab** keeps where the reader is standing (`stores/bucketViews.ts`): the folder, whether
  it is flattened, the page — as the **stack of continuation tokens** already used, a listing being
  forward only — what was searched for and what came back, and which rows are ticked. It keeps the
  page's rows there too, and for a milder version of a query tab's reason: a listing is cheap but it
  is also *forward only*, so re-reading on the way back would put the reader on page one of a folder
  they had walked six pages into. A [transfer](object-download.md) it started is **not** here: that
  belongs to the window, and closing the tab does not stop it.
- A **Backups tab** keeps nothing at all. The list is the tree's own — one folder, drawn twice —
  and it is read again on the way back for a stronger reason than a table's rows are: another
  window of this app, or the reader with a file manager, changes the folder without this one
  hearing. See [features/backup.md](backup.md#the-list).
- A **Diagram tab** keeps the picture (`stores/diagrams.ts`) — which tables are on the canvas, where
  each sits, the notes beside them, and the steps to undo. It is the only one whose state also
  outlives the *window*, written down per namespace rather than per tab, so it is read from disk
  when the tab opens rather than started empty. What is *in* the boxes is not kept at all: that is
  the catalogue's, and is read like any other tab's answer. See
  [features/diagram.md](diagram.md#where-it-is-kept-and-taking-it-away).

**A tab is named by what it shows, and a comparison by both sides**: `users ⇄ users_v2`, and the
tooltip carries `Against:` as well, because two tabs comparing `users` against two different servers
are otherwise the same tab. Asking for a pair that is already open **reveals that tab** — the mode
is state inside it, not part of what names it, so `Compare ▸ Data Only` on a comparison showing
structure switches that one rather than opening a second on the same pair.

**The tab in front is always in view.** However it got there — picked in the tree, opened by a
menu, a new query, or the neighbour of one just closed — the strip scrolls just far enough to show
it whole, and not at all when it already shows; otherwise the reader is looking at a tab whose name
is off the end of the strip.

**`F5` and `Ctrl`+`R` (`⌘`+`R`) press the Refresh in front** — a grid footer's `↻`, or a diagram's
re-read — and are refused as keys of the WebView everywhere, since there both would reload the app
and lose every tab's rows and every edit not yet applied. A query tab keeps `F5` for **Execute** and
leaves `Ctrl`+`R` as its result's Refresh; a key pressed in an open dialog refreshes nothing behind
it. One listener does it (`features/results/refreshKeys.ts`), so no view binds either key itself.

**`Ctrl`+`Shift`+`T` opens the query tab closed last**, as in a browser — every close of a query tab
with text in it is kept; see [closed-tabs.md](closed-tabs.md).

**The wheel closes a tab**, as it does in every strip of tabs there is, and the `✕` that appears
under the pointer is the other way. The press itself is refused: Chromium's middle-click autoscroll
starts there and swallows the click that would follow, and the strip scrolls the moment it holds
more tabs than it can draw — so without that the gesture worked on a short strip and quietly stopped
working on a full one.

## Options

The gear at the right of the command bar opens **Options** (`features/settings/SettingsDialog`): a
rail of sections on the left, the one in force on the right, which is the shape a reader already
knows a settings dialog by. Sections are added to that rail — never a second dialog.

| Section | Holds |
|---|---|
| General | **Theme**, dark or light, the same switch the command bar's sun/moon is. There is no choice of layout: the window has [one arrangement](window.md). |
| Editor | The **data font** — family, size, weight, with a preview line — and **word wrap** for the SQL editor, which reconfigures a live editor through a CodeMirror compartment rather than rebuilding it. |
| Records | What a **new tab** starts with: records per page (a table read and a query result alike) and the row limit a query tab caps its read at. Both are defaults, read once when a tab mounts, so changing one never moves a result the reader has already paged through. |

**A pick applies as it is made**, not behind an OK: the app behind the dialog is the preview, and a
dialog that could be dismissed half-set would need a draft of every preference to do it. The footer
therefore offers **Restore Defaults** and **Done**, and nothing that cancels. Everything is kept in
the [preferences file](../frontend.md#where-a-preference-is-kept) under one key, `vibe-db.settings`, by `stores/settings.ts` — the one place a
preference is saved and put in force.

### The font list is the machine's

The family list is **every font installed on this machine**, not a list the app ships: `SystemAPI.
ListFonts` reads the Windows font registry — the machine-wide hive *and* the reader's own, since a
font installed for one user is registered only there — strips the `(TrueType)` tag, folds a family's
`Regular`, `Italic`, `Bold` and `Oblique` variants back into it, and answers sorted. `Segoe UI Light`
and `Arial Black` survive whole, because those are families a stylesheet can name; `Arial Bold` is
Arial asked for in bold and is folded away. A few hundred families is normal, so the list is
**searched rather than scrolled**, and every row is drawn in its own family — the only honest preview
of a pick. Outside the desktop shell (a browser dev run) the host answers with nothing and the picker
offers the six families in `FALLBACK_FAMILIES`.

The default is **Cascadia Mono light 13 px**: a screenful of rows reads heavier than a paragraph of
the same weight, so data is set a weight below regular. A weight only draws as itself where the
family has it — Cascadia is variable and does, Consolas and Lucida Console ship 400 and 700 alone, and
Windows then rounds to the nearest they have. Sizes run 10–16 px, which is what a 28 px row can hold.

The pick is written onto the root element as `--font-data`, `--font-data-size` and
`--font-data-weight`, ahead of `--font-data-fallback`, which is why nothing rebuilds, why a family the
machine turns out not to have still lands on something monospaced, and why a column fit measures the
font the reader actually chose.
