# The command palette

[← Features and UI behaviour](../features.md)

**`Ctrl K`** (`⌘K` on a Mac) opens the palette in every [layout](layouts.md), and pressing it again
shuts it. The Activity Rail and the Connection Hub also draw a search box for it — in the middle of
the title bar, and on the bar over the work area — since a shortcut nobody has been told about is
one nobody presses. It is `app/layout/CommandPalette.tsx`, and its open state is the window's
(`useUIStore.paletteOpen`), so switching layout with it open does not lose it.

## What it finds

Four groups, in this order, matched by every word typed against the entry's name, its hint and its
group:

| Group | Entries |
|---|---|
| Actions | New Connection, New Object Store, New Query — or New Bucket where the work area is a bucket — Backup where the command bar's Backup is live, Automation, History Log, show or hide the tree, switch theme, Options |
| Open tabs | Every tab in the strip, with its kind; picking one brings it to the front |
| Layout | The two layouts not in use |
| Tables | Every table, view or collection **already in the tree**, with the connection and namespace it is in. Only shown once something is typed, and at most fifty |

**An action is the command bar's own callback**, dead where the button is dead — the palette is one
more place to press it, never a second way of doing it. Picking a table is a double-click on its
tree row, so it opens the same tab. The Tables group reads **only what the tree has loaded**: a
database nobody has expanded has not been listed, and the palette asks the server nothing to find
out.

## Keys

`↑` and `↓` move through the list, `Enter` runs what is highlighted, `Esc` shuts the palette. The
list is a `listbox` owned by the box's `combobox`, so a screen reader follows the highlighted entry.
