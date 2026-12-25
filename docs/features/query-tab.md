# Query tabs

[← Features and UI behaviour](../features.md)

**New Query** sits in the command bar beside **New Connection**, and as the `+` at the end of the tab
strip; both open the same tab, which inherits the selected connection and namespace, falling back to
whichever connection is open. **`New Query` also heads the right-click menu** of every row of an open
connection from the connection itself down to a table — a database, a schema, a folder, a table, a
view, a routine — and opens the tab on that connection, in the namespace the row sits in; on the
connection's own row, wherever the connection is pointed. It is offered nowhere a namespace is not
what the row is about — under a table, on a backup, an account or the monitor — and not on a shut
connection, a tab on which could not run what it was opened for.

A query tab carries its own toolbar, editor buffer, database and row limit, so several tabs can sit
on the same connection without treading on each other. The toolbar picks the database, then
**Execute** (`F5` or `Ctrl`+`Enter`) or **Explain** runs the statement — `Ctrl`+`R` is the result's
Refresh, [as everywhere](shell.md#tabs); **Format**
(`Ctrl`+`Shift`+`F`) lays it out — **each key is in its button's tooltip** rather than on a keycap
beside it, a toolbar this full having no room for two more things to read past, and **none of the
three runs from inside a dialog**, whose keys are its own; **Save Snippet**
names it and keeps it, which is [snippets.md](snippets.md); **Stop** cancels it; **Transaction**
turns autocommit off — for the whole connection rather than for this tab, which is
[transaction.md](transaction.md). `Ctrl`+`F` searches the buffer itself and has no button, being the
editor's rather than the toolbar's — see [finding text in the
buffer](../editor.md#finding-text-in-the-buffer).

- The namespace is applied on a connection pinned for that one statement — `USE` on MySQL,
  `SET search_path` on PostgreSQL — so the pool's other connections keep whatever they had. On
  PostgreSQL the database also decides *which pool* the connection comes from. On MongoDB it is
  simply the database the command is addressed to; one connection reads them all.
- A statement that returns rows fills the grid; one that does not reports its affected-row count.
  Which path a statement takes is decided by its leading keyword, read past any leading comments,
  plus a `RETURNING` clause on PostgreSQL, where that is what makes a write answer with rows. On
  MongoDB it is decided by the *method*: `find` and `aggregate` answer with documents, `insertOne`
  and `deleteMany` with a count.

## The tabs are still there next time

**A query tab outlives the app closing.** Every query tab in the strip is written down as it is
edited — its title, its connection, its namespace, its buffer and its row limit — and they are opened
again, in order, the next time the app starts, with the one that was in front in front again. A query
tab *is* its buffer: nothing else holds what was typed there, and closing the window is not asking for
it to be thrown away.

- **Only the question is kept, never the answer.** The rows a statement returned are not written to
  disk: a result restored from last week would be an account of a server as it was, drawn as if it
  were now. Rows survive a tab being looked away from, which is a glance; they do not survive the
  app closing, which is a week. A restored tab opens with an empty `Result` and its statement ready
  to run.
- **A tab is restored whether or not its connection is dialled**, and it simply cannot run until it
  is — `Execute` is grey while there is no session, exactly as it is for a tab opened by hand against
  a connection that has been closed.
- **No other kind of tab is restored.** Every one of them names something on a server — a table, a
  definition, a comparison, a list — and holds no text of its own, so it is opened again from the
  tree in one press.
- **A query tab that is closed is not lost either**: it is kept, and `Ctrl`+`Shift`+`T` opens it
  again — see [closed-tabs.md](closed-tabs.md).
- It is kept in the [preferences file](../frontend.md#where-a-preference-is-kept) under `vibe-db.queryTabs` by `stores/savedQueries.ts`, on its own
  clock rather than on the keystroke's, so a burst of typing costs one write rather than one per key.

## What Explain shows

**Explain runs the statement and asks about it as well.** `Result` therefore holds the statement's own
rows — the same rows Execute would have put there, writable on the same terms — and two more panes
appear beside it, `Summary` and `Explain`, holding what the server said it was going to do. It is
guarded like Execute for exactly that reason; see
[What gets confirmed before it runs](connections.md#what-gets-confirmed-before-it-runs).

- **The plan is read before the statement runs**, and that order is the whole of what makes it worth
  reading: asking afterwards would ask about a server the statement has already changed, and what
  `DELETE FROM t` was going to do is not what the planner says once the rows are gone. On MongoDB it
  also means a command with no plan answers `UNSUPPORTED` while it has still changed nothing.
- **The plan is read by the driver, never by the frontend.** Each engine asks in two forms — the
  `EXPLAIN` a reader would have typed, and the JSON form that carries a number per step — and both
  land in `driver.Plan`. **Neither is ever the `ANALYZE` form**: the statement runs once, on the path
  every statement takes, and the plan alongside it is an estimate. Where the plan is asked for by
  writing `EXPLAIN` in front of the statement (MySQL, PostgreSQL), a statement that does not start
  with a plannable word is **not planned** (`sqlkit.Explainable`): `EXPLAIN ` in front of
  `ANALYZE DELETE FROM t` is `EXPLAIN ANALYZE DELETE`, which would run the DELETE before the
  statement itself had even failed.
- **Either form may fail on its own and the other is still shown.** A plan that cannot be had at all
  is no plan rather than a failure: the statement has run, its rows are in hand, and the two extra
  panes simply do not appear.
- `Summary` is what the plan says about itself, in the engine's own wording: a total cost and a
  startup cost on PostgreSQL, a query cost and a table count on MySQL, the winning stage and how many
  plans lost on MongoDB. It is a list of pairs rather than a fixed set of fields, because a field for
  a fact an engine has not got would only be filled with a zero that read as an answer.
- **`Explain` holds three tabs**, and they are three because they answer different questions:
  - **`Grid`** — the engine's own EXPLAIN, exactly as it answered: MySQL's grid of access types,
    PostgreSQL's plan text down one column, MongoDB's one document. Nothing is normalised, reordered
    or renamed — a reader who reaches for Explain knows these words, and rewriting them would put this
    client between them and their server.
  - **`JSON`** — the plan document as the server wrote it, laid out, with numbered lines and folds.
    It is where a step's cost and the shape of the tree actually live, and it is the answer to "but
    what did the server *say*", which no reading of it can be.
  - **`Statistics`** — one row per kind of step: how many there are, what they cost between them, and
    what share of the plan that is, dearest first. It counts a step's **own** cost, meaning what it
    adds beyond what it reads, so the shares add up to the plan rather than to several times it.
- **A step the engine did not price is left blank, not zeroed.** MySQL prices reading a table and
  evaluating its rows; it does not price the sort or the grouping above them, and a `0.00` there would
  read as free rather than as unpriced. A document store prices nothing at all, so its statistics carry
  no cost columns — `Costed` says so, and the grid is not left to infer it from a column of zeroes.

## What a MongoDB tab runs

The editor takes the shell's own commands, and the driver reads them whole — the grammar is small
enough to. `db.<collection>.<method>(…)` for a collection, `db.<method>(…)` for the database, plus the
cursor methods a read is bounded by:

```javascript
db.users.find({ tier: "gold" }).sort({ joined: -1 }).limit(20)
db.users.findOne({ _id: ObjectId("507f1f77bcf86cd799439011") })
db.orders.aggregate([
    { $match: { total: { $gt: 100 } } },
    { $group: { _id: "$customer", spend: { $sum: "$total" } } }
])
db.users.updateMany({ tier: "gold" }, { $set: { note: "reviewed" } })
db.getCollection("audit-log").countDocuments({})
db.runCommand({ collStats: "users" })
```

- **The arguments are documents, not text.** A field name and a value reach the server as *values*, so
  there is nothing to quote and nothing a reader typed can be read as anything else.
- **The shell's constructors are read as themselves**: `ObjectId`, `ISODate` / `Date`, `NumberLong`,
  `NumberInt`, `NumberDecimal`, `UUID`, `BinData`, `Timestamp`, `RegExp`, `MinKey`, `MaxKey`, a
  `/pattern/flags` literal, and `new` in front of any of them. A filter that spelled an ObjectId as a
  string would match nothing and say nothing about why, which is the whole reason this is a parser and
  not `JSON.parse`.
- **It is not JavaScript.** There are no variables, no arithmetic and no control flow, because a client
  that half-implemented them would be a client whose answers could not be trusted. **Anything beyond
  the methods this side knows is `db.runCommand({…})`**, which reaches the server verbatim — and the
  error for an unknown method says so.
- **A `find` on one collection is writable**, its documents mapping one to one onto stored ones with
  `_id` addressing them. A projection that leaves `_id` out is read-only, for the same reason an
  aliased key column makes a SQL result read-only: the row it names can no longer be found.
- **Explain** works on `find` and `aggregate`, those being the two with a plan; anything else answers
  `UNSUPPORTED` rather than pretending — and it answers **before the command runs**, so explaining an
  `insertOne` inserts nothing. `Explain` → `Grid` holds the plan as one row whose cells are the plan's
  own nested documents, **View Value** being where one is read, and `Statistics` holds the same answer
  as its stages: `FETCH`, `IXSCAN`, or the `$cursor` that feeds a pipeline and the plan under *it*.
  There is no cost and no row estimate, a document store pricing nothing, so those columns are not
  drawn; see [What Explain shows](#what-explain-shows). A server on the slot-based engine reports its
  plan twice — as stages and as the slots it compiled them into — and it is the stages that are read.
- **`Ctrl`+`Shift`+`F` lays a command out** the way it lays a statement out: a brace holding more than
  a line comfortably carries goes down the page, and one that does not stays across it. Nothing a
  server would notice changes.

## What a Redis tab runs

**A newline ends a command.** There is no terminator to leave out — a Redis command is a line of
arguments — so a script is its lines, and a semicolon at the end of one is read as punctuation and
dropped, because every file this app writes ends its statements with one. An argument is a run of
characters with no space in it, or a quoted run: `SET greeting "hello world"` is three arguments, and
`redis-cli`'s own escapes (`
`, `A`) work inside the quotes. A quote **anywhere** in an argument
opens a quoted run, exactly as `redis-cli` reads one, so JSON typed bare loses its quotes and JSON
typed inside `'…'` does not.

**What comes back is drawn in whichever of four shapes it has**: one value in one cell, a list as
rows, a list of lists as a column per position (`XRANGE`), and the pairs of a map as Field and Value
(`CONFIG GET`, `XINFO STREAM`). A key that is not there is a NULL cell rather than an error, that
being what the server actually said.

**A handful of commands are refused before they are sent**, each because the reader could not see
what it would do. `SELECT` and `SWAPDB` change which database the *connection* is on, and that
connection is one of a pool shared by every read of that database — a tab that ran one would leave
the grid reading from somewhere else at a moment nothing could predict; the database a tab reads is
the one it was opened on. `SUBSCRIBE` and `MONITOR` never answer, and would hold a pooled connection
open for as long as the app was. `MULTI`, `WATCH` and `EXEC` cannot span two commands here, each
being sent on its own connection. `EXPLAIN` has no meaning: Redis has no plan to ask for.

**`FLUSHDB` and `FLUSHALL` are confirmed on a laptop as well as on production.** They are classified
*unfiltered* rather than destructive — they name nothing and therefore take everything, which is
exactly what a `DELETE` with no `WHERE` is — and that is the one class this app stops for wherever it
is run. See [what gets confirmed before it runs](connections.md#what-gets-confirmed-before-it-runs).

## One Execute runs the whole script

**Execute runs whatever the editor holds**, whether that is one statement or twenty. The text is cut
into the statements it carries and they run in order on the same connection, stopping at the first
the server rejects.

- **Where a statement ends is the engine's**, so the splitter is the driver's: `sqlkit.Split` reads
  the semicolons that are *not* inside a string, a quoted identifier, a line or block comment, or —
  on PostgreSQL — a `$tag$ … $tag$` body, which is how a function carries semicolons of its own. A
  backslash escapes a quote on MySQL and does not on PostgreSQL, so `'C:\'` is one string there and
  a runaway one here. A chunk with no statement in it — trailing whitespace, the comment a script
  ends on — is dropped rather than sent. MongoDB reads the same semicolons through the same lexer,
  with `//` opening a comment and both quotes opening a string.
- **The grid shows the last result set the script produced**, so a script ending in a `SELECT` shows
  it and one ending in an `UPDATE` keeps the last set it did return. A script where *no* statement
  returned one — every statement a `SET`, an `UPDATE` or an `INSERT` — still answers with an
  **empty** result rather than a missing one: `columns` and `rows` are lists on the wire and never
  null, so `Messages` is the whole of what there is to read and `Result` is empty rather than the
  frontend having nothing to draw.
- **`rows affected` is the whole script's**: the counts of every statement added up, so an `UPDATE`
  between a `BEGIN` and a `COMMIT` reports the rows it changed. `Messages` says which statement
  changed how many. A statement that changes no row counts for nothing — SQLite repeats the last
  write's count for one, which its adapter drops.
- **A `Messages` pane appears beside `Result` for a script**, listing every statement with its row
  count, its affected count, its time and either `OK` or the server's own wording. It is a
  `ResultGrid`, because it is rows and columns.
- **A rejection is a message, not a failure — for a script.** One statement on its own still fails
  as a failure, so the output panel shows the server's wording where the reader is looking; but the
  statements above a rejected one *did run*, and throwing would hide how far the script got. A
  script that stops opens the `Messages` pane by itself, and its `Messages (n)` tab says how many
  statements there were to account for.
- **A script that stopped says so in `Result` as well**, wherever no statement before the failure
  returned rows: the pane draws the failure — its code, the server's wording, and which statement
  the script stopped at — and never `Statement finished. 0 rows affected.` That line used to be
  what a script whose **first** statement failed looked like, which is how a connection lost under
  an `UPDATE` read as a write that matched nothing. `Messages` is offered for such a script too,
  though it holds one outcome: it is still a script, and its failure is what that pane is for.
- **Rows are paged under the grid by the same pager the table view has.** What a read returned is a
  *prefix* of the result, and the pager cuts pages out of it in memory — turning to a page it
  already holds reads nothing. A total shown as `1,000+` on the status line says the prefix stopped
  at the toolbar's `Limit`, and that is also what keeps `Next` alive on the last page: asking for a
  page past the prefix, or picking `All rows…` under the grid, **replays the statement for as many
  rows as that needs**. So lifting the bound really does load all, and paging is never stuck at the
  limit. Two things follow from the replay: a statement
  with no `ORDER BY` may reshuffle what lands on a page, and the reader keeps their page number
  across a read of the same statement — only a different statement sends them back to page one.
- **A header's `⋮` menu sorts the result in memory**, since there is no statement to re-order: it
  reaches the rows fetched so far and no further, so on a truncated read the prefix is sorted rather
  than the table. Fetching more re-sorts what arrives. A different statement drops the sort. **A
  query result is not filtered** — narrowing belongs to a tab whose rows come from a statement this
  side writes, which is the table tab.
- **Errors surface in the output panel below the editor**, with the code, the server's own wording
  and the engine's error code, never as a dialog. A cancel is reported as `QUERY_CANCELLED`, not as
  a failure.
- Progress shows in two places: the **strip under the toolbar** ([`BusyBar`](../frontend.md)) — the
  cat, the word `Running…` and a line sweeping the width of the tab, which is the one a reader
  cannot miss — and a spinner on the pager under the grid. Previous rows stay on screen until the
  new ones land, which is exactly why the strip is needed: a pane full of the last answer looks like
  a pane full of this one.
- **How many rows came back, and how long it took, are on the grid's own status line** — not on a
  strip of their own under the panel. There was one, and it said `325 rows · 5,077 ms` directly
  beneath a line already reading `Record 1 of 325`: two accounts of one read, a row apart. The
  elapsed time went with it, `ElapsedMs` still crossing the wire for whatever wants it next.

## How long a run is given

**A run the reader can Stop is given no deadline at all.** How long a statement takes is not knowable
from this side — a report over a year of rows, a migration, a `COUNT(*)` on a big table are all
minutes of perfectly ordinary work — so the bound is the reader's own press, which is
`rowsTimeout`'s rule for [a streamed read of every row](row-limit.md) applied to a statement. Execute,
Explain and a console line all go through the one bound method and all carry a **run id**, which is
what Stop cancels; a run without one keeps a clock, nothing on this side being able to end it.
**Closing the tab presses Stop.** The button goes with the tab, so a statement still running when its
tab is closed is cancelled rather than left holding its locks on the server with nothing left to stop
it — and a [schema search](search.md) closed mid-run is stopped the same way.

**Whose timeout a long statement has is therefore the server's**, which is where such a limit belongs:
`max_execution_time`, `statement_timeout`, a query governor — administered per database and per
account by whoever owns the database. A clock in a client second-guessing them is how a statement the
server was happy to run comes back as a failure.

- **Where a clock this app set does still run out, it says so**: `RUN_DEADLINE`, never `TIMEOUT`. The
  two are different failures — one is a server that did not answer, the other a server that is *still
  working* while this side stopped waiting — and the statement may well still be running on the far
  side, so it is never something to retry blindly. Which operations keep a clock, and how long, is
  [the error's own row](../errors.md).
- **It is one seam** (`stopped`), because a deadline reaches the driver as an ordinary cancelled
  context and comes back in that engine's words: four engines call a cut-off statement a timeout and
  PostgreSQL calls it `57014` — the same code its *own* `statement_timeout` uses. So both are
  reclassified, and **only while this app's context is what expired**: a server's own limit, a reader's
  Stop (`QUERY_CANCELLED`) and a syntax error that landed at the same moment all keep their own answer.
- **The History Log gets the same wording**, the note being taken after the reclassification rather
  than before — a log that said the server timed out would be the same wrong answer, kept.

