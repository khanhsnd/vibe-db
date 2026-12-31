# Features and UI behaviour

Working: connection profiles (create / edit / delete) for **MySQL, PostgreSQL, SQLite, SQL Server,
Oracle, MongoDB and Redis**,
**over an SSH tunnel, with TLS held to a certificate this machine trusts, and signing in by AWS or
Google cloud identity as well as by password**, Test Connection
with server version and latency, connect / disconnect, **an environment label that colours a
connection everywhere and stands between the reader and a statement they cannot take back**,
**laying a script out and warning about it before it runs**, **a value viewer that reads a cell as
the JSON, GeoJSON, array or blob it holds**, **creating and dropping a database**,
**tables, views, materialized views, sequences, events, routines and triggers listed per namespace**,
**a table list of what the catalogue keeps about
each table**, **a table's fields, indexes, foreign keys and partitions in
the tree and in a designer tab**, **schema changes from the tree's context menu** — new / rename /
empty / truncate / drop a table, add / edit / rename / drop a field, add or drop an index, a
foreign key or a partition, drop a view, a routine or a trigger — **reading and writing the
definition of a view, a materialized view, a sequence, an event, a
function, a procedure or a trigger**, **running a routine with its arguments filled in, beside the
definition that declares it**, **refreshing what a materialized view stores**,
**a column's comment read and written wherever the engine keeps one**, **a namespace drawn as boxes and the foreign keys between them, arranged, annotated
and exported — with a dragged line declaring a key**, table data browsing with pagination, cell editing plus row
insert and delete on any grid whose rows can be traced to one table, **a manual transaction — autocommit
off, and Commit or Rollback when the reader says so**, **the users a server knows, what each of them
has been granted, and the statements that change it**, **what a server is doing right now, what it was
started with, and ending a statement or a connection**, **exporting a grid to CSV, JSON
or SQL**, **backing a SQL namespace up into a folder the app keeps, and restoring
one**, **running the engine's own mongodump, mysqldump or pg_dump — and putting one of those files
back**, **any of those jobs on a clock — a nightly backup, an hourly export, a comparison that
watches two tables for drift**, query tabs with completion that **run a whole script**, **a console that runs one statement
at a time and keeps the transcript**, **running a file of statements against a connection**,
**an S3-compatible object store beside the databases — its buckets in the same tree, a folder at a
time in a grid, an object's headers, permissions, tags, versions and preview in seven panes under it,
searched by name across a bucket, and objects brought down in parallel ranges that survive being
interrupted**,
**an AI agent such as Claude reading a connection — always read-only — through `vibe-db mcp`**,
**marking a connection with a colour that washes down the sidebar**, **a history of every statement
run, kept on disk and put back in the editor by a double-click**, **a library of the statements the
reader named, kept in a file and offered by that name in every editor**, **a log of everything the window
has run, across every connection, on one clock**, passwords in Windows Credential
Manager, and the full layout shell with dark and light themes and a **data font the reader picks**.

Not there yet: a scheduled job **fires only while the app is open** — nothing is installed on the
machine and no service is left behind, so a laptop that was shut at two in the morning ran nothing at
two in the morning; and **nothing is put back on a schedule**, a restore and an import being the two
jobs whose outcome cannot be read off a log afterwards. A server **variable cannot be changed** from
the monitor — reading one is the same
question on every engine and setting one is five different statements, two of which do not take effect
until a restart, so it is done in a query tab where the server answers for itself. An **Oracle
routine that hands a value back** is not run from the definition tab: a PL/SQL block answers with
nothing, so an `OUT` parameter reaches a client only through a bound variable — and a bound call
would not be the statement the preview showed.
A MongoDB view has no definition to open, being declared by a document rather than by a statement.
A **partition is added, emptied and dropped but not reorganised**: splitting, merging and exchanging
one are four more grammars again, and each of them moves rows. A **SQL Server Agent job** is not
listed, being made by calling a procedure in `msdb` rather than declared by a statement anything
could read back. An export writes what the grid holds rather than replaying the statement for
everything behind it.

## One feature to a file

This page is the index and holds no behaviour of its own. Each feature is [its own
file](features/), so a change lands in one place and a reader is never scrolling past four features
to reach the one they came for. How the docs are laid out is written down in
[CLAUDE.md](../CLAUDE.md#how-the-docs-are-written).

| Feature | Read |
|---|---|
| Picking an engine, filling a profile in, TLS, a proxy, SSH, the environment guard, a connection's colour | [features/connections.md](features/connections.md) |
| A MongoDB connection that names a secondary, and how it finds the primary | [features/replica-set.md](features/replica-set.md) |
| Whether a connection is still open — the liveness ping and `Connection lost` | [features/liveness.md](features/liveness.md) |
| A connection that refuses to send anything that writes | [features/read-only.md](features/read-only.md) |
| An AI agent reading a connection through `vibe-db mcp` | [features/mcp.md](features/mcp.md) |
| What each of the seven engines has, and what it has not | [features/engines.md](features/engines.md) |
| The tree, what a level loads, filtering it, and the table list | [features/schema-tree.md](features/schema-tree.md) |
| A Redis key space: the grid of keys, the prefix tree, the search bar, the key panel | [features/key-space.md](features/key-space.md) |
| An object store: the connection, its buckets, browsing a folder at a time, an object's own panel | [features/object-storage.md](features/object-storage.md) |
| What a service keeps about one object: the seven panes under the grid | [features/object-panel.md](features/object-panel.md) |
| Finding an object in a bucket of forty million | [features/object-search.md](features/object-search.md) |
| Bringing objects down and putting them up: the queue, the ranges, the resume | [features/object-download.md](features/object-download.md) |
| Finding text across a schema | [features/search.md](features/search.md) |
| Comparing two tables, and making them agree | [features/compare.md](features/compare.md) |
| Drawing a namespace as boxes and the lines between them | [features/diagram.md](features/diagram.md) |
| The tree's schema changes, `New Database`, and the designer | [features/schema-changes.md](features/schema-changes.md) |
| A table cut into pieces: listing them, adding one, emptying one, dropping one | [features/partitions.md](features/partitions.md) |
| A definition — a view, a materialized view, a sequence, an event, a routine, a trigger: reading it, declaring one, saving it back | [features/definitions.md](features/definitions.md) |
| Running a function or a procedure with its arguments filled in | [features/routine-run.md](features/routine-run.md) |
| The users a server knows, what they may do, and how a grant is made | [features/accounts.md](features/accounts.md) |
| What a server is doing, its status and its variables, and ending a process | [features/monitor.md](features/monitor.md) |
| The four **live charts**: sessions, traffic, queries, throughput | [features/metrics.md](features/metrics.md) |
| What a server already ran **slowly**, and turning that recording on or off | [features/profiler.md](features/profiler.md) |
| A value too long to send to the grid: what is kept back, and what reads the whole of it | [features/long-values.md](features/long-values.md) |
| Dumping a table or a schema, and the Import and Export wizards | [features/transfer.md](features/transfer.md) |
| Backing a namespace up, the list of backups, and restoring one | [features/backup.md](features/backup.md) |
| Running a backup, an export, a dump or a comparison on a clock | [features/automation.md](features/automation.md) |
| Running the engine's own mongodump, mysqldump or pg_dump — and putting one back | [features/tools.md](features/tools.md) |
| The table tab: opening it, paging it, and its two panels | [features/table-tab.md](features/table-tab.md) |
| Following a foreign key from a table tab: the header's arrow and the cell menu's Go to | [features/references.md](features/references.md) |
| Query tabs, Explain, a MongoDB tab, a Redis tab, running a whole script | [features/query-tab.md](features/query-tab.md) |
| `Format`, what the editor says before anything runs, and the log every statement is kept in | [features/script.md](features/script.md) |
| A table or a column name the catalogue has not got, marked as it is written | [features/unknown-names.md](features/unknown-names.md) |
| `Ctrl`+click to a definition, and renaming an alias or a `WITH` name | [features/editor-names.md](features/editor-names.md) |
| The console, and Execute SQL File | [features/console.md](features/console.md) |
| The snippet library: naming a statement, `${…}` fields, and reaching one by name | [features/snippets.md](features/snippets.md) |
| The History Log: every statement the window has run, on one clock | [features/log.md](features/log.md) |
| How many rows are read: the page size, and why a query has no limit and is streamed | [features/row-limit.md](features/row-limit.md) |
| The output panel, the history pane, editing a result, exporting a grid | [features/results.md](features/results.md) |
| Turning autocommit off: Begin, Commit and Rollback by hand | [features/transaction.md](features/transaction.md) |
| The record panel: the focused row of a table tab as a form or as JSON | [features/record-panel.md](features/record-panel.md) |
| Filtering and sorting a table tab | [features/filter-sort.md](features/filter-sort.md) |
| Reading a value whole, and why bytes arrive as `\x…` | [features/value-viewer.md](features/value-viewer.md) |
| The ☰ menu, the data search box, the status bar, the dividers, the tab strip, Options and the font list | [features/shell.md](features/shell.md) |
| The window's one arrangement, the sidebar's two sections, moving the tree to either edge | [features/window.md](features/window.md) |
| Closed query tabs, `Ctrl`+`Shift`+`T`, and the sidebar's History section | [features/closed-tabs.md](features/closed-tabs.md) |
| The update button, how a release is found and installed, and publishing one | [features/updates.md](features/updates.md) |
| The rounded cards, the light behind them, everything that moves and turning it off | [features/look-and-motion.md](features/look-and-motion.md) |
| The start page: recent connections, recent queries and saved queries when no tab is open | [features/start-page.md](features/start-page.md) |

## Grid behaviour

Every table in the app is one component, `ResultGrid`, and it looks and behaves the same wherever it
appears: a two-line header, drag-selected cell ranges, in-place editing, resizable columns.
**[grid.md](grid.md) is the specification** — read it before changing any table, and add to it rather
than to a call site.
