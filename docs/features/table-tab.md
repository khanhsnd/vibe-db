# The table tab

[← Features and UI behaviour](../features.md)

**Double-clicking** a table opens a data tab; a single click only selects it, and reads nothing from
the server. **Until the first page lands the pane says so** — `Loading <table>…` under a spinner,
from `shared/ui/Loading` — because a grid with no columns yet is a blank pane and a table of any
size can take seconds to answer. Only the *first* read gets it: once rows are on screen a re-read
leaves them there rather than blinking — and what says it is working is the **strip under the
toolbar** ([`BusyBar`](../frontend.md)) — the cat, `Loading <table>…` and a sweeping line — beside
the spinner on the pager, because the pager is at the far end of the pane from the button the reader
just pressed.

**A page in hand is read once.** Looking at another tab and coming back reads nothing: the rows are
the rows the reader left, and so is the row they had added and not yet applied — see
[what a tab keeps](shell.md#tabs). What sends for more is a **changed question** — another page,
another limit, another order, another filter, or the connection dialled again — or the **`↻`** under
the grid, which is the same Refresh every grid's footer has ([grid.md](../grid.md#the-bar-under-it)).
It re-reads the table's shape too — see [what a Refresh reads](schema-tree.md#what-a-refresh-reads).
The status line's `Last Refresh` is therefore the age of what is on screen and means it.

A tab loads 100 rows per page by default, ordered by primary key so paging is stable —
until a header's `⋮` menu, or the Filter & Sort panel, gives it keys of its own; those travel into the
read's `ORDER BY` and therefore order the whole table rather than the page on screen.
**Paging lives on the right of the bar under the grid** — first, back, the page typed into a box,
forward, last — with the **page size** beside it written out, `100 / page`, which is also where every
row is asked for; see [the row limit](row-limit.md). **Under that bar is the status
line**: the read that produced the rows with a copy beside it, where the reader is in what it
returned, and how long ago it landed. The left of the control bar is where rows are added, deleted,
applied and discarded: it is the same `GridFooter` every grid has, and [grid.md](../grid.md)
specifies both it and the line under it. Above the grid is one toolbar: **Export** against its right
edge, **Filter & Sort** on the left of it — see [filtering and sorting](filter-sort.md) — and before
that two independent toggles, since they occupy different edges:

**Both panels are dragged, and the size is remembered.** The handle between a panel and the grid is
the divider itself and lights up `--accent` under the pointer; the bounds stop a drag leaving either
panel too small to read or the grid with nothing left. A panel's width or height is kept per
*combination of open panels*, so the list the reader widened is that width the next time they open
it — see [frontend.md](../frontend.md) on `panelIds`.

- **`Cell Editor`** opens a panel beside the grid for the selected cell — below it unless the
  reader moved it (see [where the Cell Editor sits](#where-the-cell-editor-and-the-ddl-sit)) — and **what is typed into it
  is on the cell as it is typed** — staged exactly as an edit in the grid is, so the cell turns
  pending, the footer's ✓ lights up, and clicking ✓ writes it without a second press anywhere. The
  panel holds no draft of its own: it shows the cell as it now stands, so after a write and a reload
  it shows what the server answered with rather than what was typed — a `jsonb` value comes back
  normalised — and a row the reload moved to another position is never written over with text typed
  against the one that was there. Opening a cell stages nothing, a JSON layout included: only a
  keystroke, a paste or the NULL box is an edit. **Discard** puts that one cell back to what the
  server holds; **Apply** is the footer's ✓ from where the reader is typing — it writes *every*
  pending change, `UPDATE … WHERE <primary key>` for each, and reloads. A table with no primary key is
  read-only, because no single row can be identified. MySQL adds a `LIMIT 1` belt to the braces;
  PostgreSQL has no such clause and does not need one, since the key already names one row.
  **A query result has the same panel**, from the button on its own head strip beside Export: it is
  one `CellEditor` on both surfaces, and the line under it says why a value cannot be written back
  where it cannot — a table with no primary key here, a result no `UPDATE` can name there.
- **`Ctrl+S` inside an editor panel is that panel's Apply**, and is bound *on the panel* rather than
  on the window — which is the whole design: a write is asked for from where the reader is typing,
  never from wherever focus happened to be. It is disabled for exactly the reasons the button is,
  since both read one answer. The keystroke's default is stopped whether or not there is anything
  pending, because the WebView's own `Ctrl+S` is a Save As dialog. The
  [key space](key-space.md#the-key-panel-is-always-open)'s panel takes it from here, being the same
  shape, though its Apply stages a draft rather than writing.
- **`Record`**, beside it, opens a panel showing **the focused row whole** — as a form or as JSON,
  typed into either way, with Apply and Discard as the Cell Editor has them. It starts **shut** on
  every tab. It is [record-panel.md](record-panel.md).
- **`Transaction`** turns autocommit off for the whole **connection**, and is the same menu the
  query tab carries. What it means and why it is not a fact of this tab is
  [transaction.md](transaction.md).
- **`DDL`**, beside it, toggles a panel of the statements that create the table, read through
  `CreateStatements` when the panel opens — the read a dump's structure half and a
  [DDL comparison](compare.md) already make — and shown exactly as the server spelled them. It
  copies them or opens them in a query tab, and runs nothing. It is docked like the Cell Editor —
  see [where the Cell Editor and the DDL sit](#where-the-cell-editor-and-the-ddl-sit) — and its `×`
  is the toggle turned off. A document store and a key space draw no button.
- **`Column`** opens a checkbox list to the left of the grid that picks which columns show.
  Unchecking the last visible column is blocked, so the grid can never go blank. An **`All`** box
  heads the list with a `shown/total` count: checked with every column showing, half-checked with
  some hidden, and pressing it shows every column — or, with all of them showing, hides every one
  but the first, for the same reason. A **search box** above it narrows the *list* to the names
  holding what was typed (any case; `Esc` or `×` clears it) — it hides nothing from the grid, and
  while it is narrowed the box reads `All listed` and shows or hides only the columns listed,
  still keeping one column showing. Selection is
  cleared on a change, because the cell coordinates the grid reports are positions among the
  *visible* columns and the view maps them back to real column indexes. **Right-clicking a column
  header hides or restores columns too**, alongside the copy and paste items every grid's header menu
  has — one hidden set, either way in. [grid.md](../grid.md) specifies that menu.
- **A column is dragged into place by its header**, and where a table's columns were put is
  **remembered against that table** — which connection, which namespace, which table — so opening it
  again next week, or after the app has been closed, opens it arranged. A query result is arranged
  the same way but remembers nothing: there is no stored table under it to remember one against, and
  its order goes with its statement, exactly as its sort does. The order is kept by column *name*,
  so a column added to the table since, or one dropped from it, moves nothing else.
  [grid.md](../grid.md) specifies the drag.

## Where the Cell Editor and the DDL sit

**Above, below, left of or right of the grid**, picked at the end of the panel's own header: four
buttons, one per side, the current one marked by an accent border, and a grip beside them that is
dragged to an edge of the window — or pressed, to move the panel round to the next side. It is
**one answer for every table tab** (`vibe-db.cellEditor`, `useEditorDockStore`), the way the theme
is, since where a reader wants the value they type is a habit of theirs and not a fact of a table.
Each side keeps a size of its own, and moving the panel remounts the split. A
[key space](key-space.md#the-key-panel-is-always-open)'s panel stays below the grid, being the whole
key rather than one cell of a row, and a query result's panel stays under its grid.

**The DDL panel is moved the same way** — the same four buttons and grip at the end of its header —
and keeps an answer of its own (`vibe-db.ddlPanel`, `useDdlDockStore`), **right of the grid** until
it is moved. It goes round everything else, the grid and the Cell Editor together, so the two can be
open at once and each stays where it was put; moving it remounts only the outer split.

**The Record panel is moved the same way** too, with an answer of its own (`vibe-db.recordDock`,
`useRecordDockStore`), **right of the grid** until it is moved. It goes round the grid and the Cell
Editor and sits inside the DDL, so all three can be open at once.

## How a toolbar toggle reads when it is on

A toggle that is on — `Cell Editor`, `Record`, `Filter & Sort`, `Column`, `Flatten` — is
drawn with an **accent border round an accent-tinted surface**, in full foreground, by `Button`
itself whenever `aria-pressed` is true; an open `Transaction` takes the warning colour for its
border instead. The selected surface alone was a shade away from the bar it sat on. The labels on
the table's toolbar are `fg` rather than `muted`, and every glyph carries its kind's colour.

