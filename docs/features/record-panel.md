# The record panel

[← Features and UI behaviour](../features.md)

**`Record`** on a [table tab](table-tab.md)'s toolbar opens a panel to the right of the grid that
shows **the focused row as a form**: one field per column, in the order the grid has them, each with
the column's type glyph, its name, its type and a `PK` mark on a primary-key column. It is the third
of the tab's panels beside [`Cell Editor`](table-tab.md) and `Column`, dragged and remembered the
same way, and a key space has none — a key is edited in its own [key panel](key-space.md).

**A new table tab opens with the panel showing.** Shutting it is remembered: the next tab opens the
way the last one was left (`vibe-db.recordPanel`), so a reader who does not want it presses `Record`
once and not once per tab.

## It is a form, not a second grid

Rule 7 holds: rows and columns are `ResultGrid`'s alone. The panel shows **one** row, laid out down
the page, which is the one shape a grid cannot take — so nothing here sorts, selects, scrolls
sideways or pages. Which row it shows is whatever the grid's focus is on; moving the focus in the grid
moves the form, and with no cell focused the panel says so rather than guessing.

## What typing into it does

**Exactly what typing into the cell does.** A field commits on `Enter` or when it loses focus, and
the commit is the grid's own `setCell` — so the cell turns pending, the footer's ✓ lights up, and
the write is the footer's `UPDATE … WHERE <primary key>` like every other edit. `Esc` puts the field
back to what the row holds; **Set NULL** stages a `NULL`. A field whose value is long or spans lines
is drawn as a text area. A changed field is marked `changed` in the warning colour, with the border
to match, so a reader can see what a ✓ is about to write without looking back at the grid.

**Where a row cannot be written, the form says why and edits nothing**: a read-only connection
([read-only.md](read-only.md)) and a table with no primary key give two different sentences, since
the reader fixes them in two different places.

## A key is a link

A column the catalogue says **references** another table draws a `→ <table>.<column>` link under its
field. It is the same jump a referencing cell's own link makes in the grid — it opens the referenced
table narrowed to this value — and asks the server nothing the grid's would not.
