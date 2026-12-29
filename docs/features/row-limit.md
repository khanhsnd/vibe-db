# The row limit

[← Features and UI behaviour](../features.md)

**A query has no row limit.** A reader's statement is read to its end, and a bound on one is the
`LIMIT` they wrote. The query toolbar used to hold a dropdown that stopped a read at 1 000 rows, and it
was wrong twice: a reader who had set no limit was limited anyway, and stopping *this side* of the
wire stopped nothing on the other — closing a result early makes the MySQL and PostgreSQL drivers read
and throw away every row that is left. `SELECT * FROM t` over 10 000 rows of 96 KB took 3.5 s to show
its first thousand, against 0.35 s for the same thousand asked for with `LIMIT`. How the rows of a
whole table reach the grid without freezing it is [below](#a-query-is-streamed).

What is left is the one control that sizes a page. It sits at the end of the pager and **says the size in force** — `100 / page` — so
nobody has to open anything to learn it (`GridPager`'s `PageSize`). It used to be a gear holding a
checkbox and a count; the gear read as *settings* rather than *page size*, was the same glyph as
Options, hid the number it held, and read the server once per keystroke. Now:

- **A pick applies at once**: 50, 100, 500 or 1 000 a page, and the size in force where it is none of
  those.
- **`Custom…` opens a box beside it that applies on `Enter` or on leaving it**, and `Escape` puts the
  dropdown back. It does **not** apply per keystroke: on a table tab every size is a read, and typing
  `1000` would be four of them.
- **`All rows…` sits below a rule**, with an ellipsis, because lifting the bound is a different kind
  of read rather than a bigger one. Where the total is above 50 000 (`CONFIRM_ALL_ABOVE`) it is **confirmed
  first** in a popover over the dropdown that names the count; below that it applies like any other size.

| Control | Sizes | Default | What it sizes |
|---|---|---|---|
| Grid pager `/ page` | 50, 100, 500, 1 000, or typed | 100 | One page of the grid. `All rows…` collapses the walk to a single page, so the pager sizes itself by the row total and the arrows go dead. On a **table** tab that read is streamed and watched, below. |

It travels the wire as the sentinel `app.AllRows` (`-1`), and `driverRows` translates it into the
driver's own convention of a non-positive limit meaning "read everything". A missing, zero or otherwise
nonsensical count still falls back to `app.DefaultQueryRows` / `app.DefaultPageSize` — the Go zero
value can never mean unbounded. That fallback is what an [AI agent](mcp.md) that names no count gets.

Two consequences of that convention are worth knowing:

- `buildSelect` in either adapter **drops the `LIMIT … OFFSET …` clause** for an unbounded page,
  which makes its offset moot. `MaxRows` needs no equivalent, since `sqlkit.ScanRows` already reads
  to the end on a non-positive cap. It **binds nothing at all**: a limit and an offset are numbers
  this side counts rather than anything a reader typed, so they are written into the statement, and
  one string is then both what runs and what the status line shows — the only arrangement in which
  the two cannot drift apart.
- There is no ceiling on a typed count. One would be theatre next to an unbounded
  read, and silently answering a different question than the one asked is worse than a slow grid.

## An unbounded read on a table tab is streamed, watched and stoppable

A table of a million and a half rows broke both halves of the first attempt at this: the read outran
the 15-second deadline every other read is given, and the answer would have had to cross the bridge
as one JavaScript string, a bound method's result being delivered to the WebView as exactly that. So
a table read that asked for every row and minted a **run id** behaves differently from every other
read:

- **It has no deadline.** How long every row of a table takes is not knowable ahead of time, and a
  clock that cuts it off is the very failure an unbounded read exists to avoid. `StopTableRows`
  bounds it instead.
- **Its rows arrive in batches.** `LoadTableRows` answers with the columns and the total alone and
  emits the rows as `app.EventRows` — `rows:batch`, `sqlkit.BatchRows` (5 000) rows or
  `sqlkit.HandEvery` (100 ms) at a time, whichever comes first.
  `useTableData` stitches them back together and shows the grid once the call resolves. It is still
  **one statement and one scan**: the batches are how the answer is delivered, not a walk of
  `LIMIT … OFFSET …` pages, so nothing is counted twice and no row is skipped by a write landing
  mid-read.
- **Its count arrives separately, on a clock.** `app.EventRowsCounted` — `rows:counted`, every
  `sqlkit.CountEvery` (50 ms) — and that separation is the whole reason there are two events. A batch
  fills on a round number, so a count handed over with one would step in thousands however fast the
  read ran; on its own clock it is whatever the read has *truly* reached, so it climbs the way the
  number in any other client does. The last count sent is the exact one, whatever the clock had said
  a moment before.
- **A panel over the grid reports it while it runs** — `shared/ui/FetchProgress`: how long it has been
  going, how many rows have arrived, and `Stop`. It sits *over* the rows rather than replacing them,
  because whatever the grid already held is still true; `Loading` stays out of its way. The clock is
  the panel's own, so counting seconds costs the grid nothing.
- **Stopping keeps every row the read counted** — not only the batches that happened to fill.
  `ScanRows` hands the part-filled batch over on its way out of *any* ending, a stopped read
  included, because the alternative is a count of 60 031 against a grid of 60 000: the read visibly
  losing 31 rows it had already claimed. A stop is a choice and not a failure, so those rows become
  the grid's and the total becomes the number actually held. The columns are the ones already on
  screen, so a *first* read stopped before it answered shows nothing — it had named no columns yet.
  Leaving the tab or changing the limit stops the read too, rather than leaving a scan of a million
  rows emitting batches at a listener that has gone.
- **The count where a stop lands is ahead of the last one shown**, and honestly so: `Stop` has to
  reach the server and the scan only notices between rows, so a read pulling 300 000 rows a second
  gets tens of thousands further in that time. What the grid shows is what was truly read, not what
  the panel last had room to say.

Two limits are worth knowing before pointing this at a very large table. The rows are held **twice**
while they arrive — once as the batches queue for the WebView, once as JavaScript — so memory is the
real bound, which is the trade `All` is asking for.

## A query is streamed

A run goes to the grid the same way, by the same two events, with one more in front of them:
`app.EventRowsColumns` — `rows:columns` — opens a **result set**, because a script has one for every
statement that returned rows and a table read has exactly one. `Run` itself answers with everything
but the rows, and with **which** set its columns are the header of; `stores/arrivingRows.ts` holds the
set arriving and the one before it, which is what a script that fails on its last statement shows.

- **The first rows are on screen within a tenth of a second of the server sending them**, and the
  rest join them when the last one is in. Until then the total reads `217+`, and the rows are read and
  not written to: which table they came from is part of the answer.
- **The same statement again keeps its old rows up** until the new ones are all in, so a Refresh leaves
  the reader on the page they were on.
- **Stop keeps every row that arrived**, with the `+` left on the total to say there were more.
- **A driver that answers whole is handed over the same way**: a Redis reply comes in one piece, and
  `resultStream.settle` sends it on in batches.
- **A document store's header grows.** A field first met in a late document joins at the end, and the
  rows already sent are short by it, which draws as a NULL.
- **Long values do not follow the rows**: they stay on the Go side, and past 64 MB of them go to a
  temporary file — see [long values](long-values.md).
- **What it costs is the window's memory for the rows themselves.** Three million short rows is about
  half a gigabyte there, and nothing but Stop bounds it.
