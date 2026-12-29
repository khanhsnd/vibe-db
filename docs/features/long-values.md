# Long values

[← Features and UI behaviour](../features.md)

How [many rows](row-limit.md) a read answers with says nothing about how large one is. A thousand rows of a 200 KB JSON column is 190 MB, and a bound method's answer reaches
the WebView as one JavaScript string — escaped twice, copied several times, turned into UTF-16 — so
it cost **3 GB in the Go process and killed the renderer**, to draw 200 characters of each cell.

So a value over **4 KB** (`longvalue.Limit`) stays on the Go side, packed, and what crosses is its
first 512 characters with a reference at the end. `internal/longvalue` writes that reference and is
the only thing that resolves one; `bridge/values` is where the frontend recognises it.

| | |
|---|---|
| Who asks | The query tab, the console and a table tab, with `shorten` on the read. Everything else — an AI agent, a comparison, an export job, a dump — is answered whole, because it did not ask |
| Where it happens | `driver.ValueKeeper`, handed each value **as it is scanned** by `sqlkit.ScanRows`, so a page of long ones is never held whole. A driver that ignores it is shortened after the read instead |
| What reads the whole | **View Value**, the Cell Editor, the Record panel, a copy, and a condition picked off a cell. They ask for the values they need, 8 MB at a time |
| What writes the whole | A cell edit, an insert, a delete and an export are handed the reference and put the value back on the Go side |
| Where it is held | In memory up to 64 MB a read, packed, and in a temporary file past that (`vibe-db-values-*` in the system's temporary folder, readable by this account alone) |
| How long it is held | Until the rows leave the screen: another run, another page, the tab closing. Each says so with `ReleaseValues` |

- **The file goes when the rows do**, or when the window closes. One left by a crash is removed at the
  next start that finds it a day old. It holds values out of a database, packed and not encrypted.
- **A value can be opened while its read is still running**, the shelf being in the store before the
  first row is.
- **A long cell is not typed over in place.** A click selects it and `Enter` opens the Cell Editor,
  a one-line box being no place for thousands of characters.
- **A reference whose rows have gone is `VALUE_GONE`**, never the text it came with: that text is the
  front of a value, and writing it back would cut the stored one short.
- **An in-memory sort of a query result compares the first 512 characters** of a long value. A table
  tab sorts on the server and compares the whole.
- **A key space is left out.** Its panel reads the value off the row, along with the mark saying how
  much of a container was sampled — see [key-space.md](key-space.md).
- **Copying or exporting a whole column of long values still carries all of it**, that being what was
  asked for.
