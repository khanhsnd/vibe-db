# The record panel

[← Features and UI behaviour](../features.md)

**`Record`** on a [table tab](table-tab.md)'s toolbar opens a panel that shows **the focused row
whole**: every column the grid draws, in the grid's order. It starts **shut** on every tab and is a
toggle like `Cell Editor` and `Column`. A key space has none — a key is edited in its own
[key panel](key-space.md), which is already the whole of a row.

It sits **right of the grid** until it is moved, and is moved exactly as the Cell Editor is — four
buttons and a grip at the end of its header, one answer for every table tab — see
[where the Cell Editor and the DDL sit](table-tab.md#where-the-cell-editor-and-the-ddl-sit).

## It is a form, not a second grid

Rule 7 holds: rows and columns are `ResultGrid`'s alone. The panel shows **one** row, laid out down
the page, which is the one shape a grid cannot take — so nothing here sorts, selects, scrolls
sideways or pages. Which row it shows is whatever the grid's focus is on; moving the focus moves the
panel, and with nothing focused it says so rather than guessing. A hidden column is not shown here
either, the panel drawing what the grid draws.

## Two views: Form and JSON

- **Form** is drawn as **a row of the grid turned on its side**: a `Field` column of names (type
  glyph, name, a key mark for a primary key, the type in faint mono) beside a `Value` column of
  cells, with the grid's own lines between them. A cell is typed into in place and drawn as the grid
  draws one — a NULL as `(Null)` in the null colour, a number to the right, a changed value ringed in
  the warning colour. A long value or one with a line break is a cell that wraps. Two types get a
  control of their own:
  - a **boolean** (`typeKind` `bool`) is a tick, written in the spelling the value already has —
    `1`/`0`, `t`/`f` or `true`/`false` — so a tick changes what a column says and never how it is
    spelled; a NULL gets its type's pair (`1`/`0` for `TINYINT(1)`, `true`/`false` otherwise);
  - a **date, time or timestamp** keeps its text, and two buttons beside it open the platform's own
    calendar (the grid's `CellPicker` reading: a fraction of a second or a zone is kept until
    something is picked) and write **Now**.

  A `NULL` button at the end of each cell sets the value to NULL and, pressed again, brings back
  the text it had. A column the catalogue says **references** another table draws a `↗` in its
  cell: the jump the referencing cell's own link makes, opening that table narrowed to this value.
- **JSON** is the row as one object keyed by column name, drawn in the Cell Editor's own JSON view
  (`DocumentView`): numbered lines, keys in a colour apart from their values, long lines wrapped,
  and a **fold arrow** beside every object and array. A cell that holds a JSON **object or array**
  is written in *as that value*, spliced verbatim — never through `JSON.parse`, so a large number
  inside it is not rounded — and can be folded shut. Every other value crosses the wire as text, so
  it is written as a **string** or `null` — a number shown as a number would be rounded past 2^53.
  What is typed back is read off the JSON grammar's tree (`recordJson.ts`), token for token: a
  string or `null` is the value itself, a number or a boolean is its own spelling, and an object or
  an array is stored as the JSON it is with the layout's whitespace taken out. A JSON value that
  differs from the cell only by whitespace is not a change and stages nothing. A key left out leaves
  that column as it is; a key that names no column, or text that does not parse, is said in a line
  under the box and stages nothing until it is fixed. **Format** at the right of the strip lays the
  text out again, and refuses — saying why — where it does not parse, exactly as the
  [Cell Editor's](value-viewer.md) does.

## Apply and Discard

**Exactly the Cell Editor's.** The panel holds no draft of its own: what is typed is staged on the
row's cells as it is typed, so the grid marks them pending at once. **Apply** — or `Ctrl+S` inside
the panel — writes everything staged, the footer's ✓; **Discard** puts this row's cells back to what
the server holds (a new row has nothing to go back to, and is dropped by the footer's Discard).
Where a row cannot be written the panel says why under its body and nothing is typed into: a
read-only connection ([read-only.md](read-only.md)) and a table with no primary key give two
different sentences, since the reader fixes them in two different places.
