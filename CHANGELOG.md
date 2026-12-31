# Changelog

Every release of Vibe DB, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/). The release workflow publishes a version's section below
as that release's notes, so write a change under **Unreleased** as it lands — how a release is cut is
[docs/features/updates.md](docs/features/updates.md#publishing-a-version).

## [Unreleased]

### Added
- The app moves: tabs slide, a dialog grows out of the button that opened it, menus, folders and new
  results come in, a light circles a tab while its statement runs, a saved cell turns green for a moment,
  and the other theme opens as a circle from its button.
- **Options → General → Animations** follows the system's setting, or turns all of it on or off here.

### Changed
- A rounder look: the sidebar and the work area are two cards over a soft light, in both themes.

## [1.17.0] - 2026-12-31

### Changed
- The portable Windows build updates itself: the update button downloads the new ZIP, checks it, swaps
  the exe in place and opens it again, with no installer and no administrator prompt. If the new exe
  cannot be put in place or started, the old one is put back. A portable copy of 1.16.0 or earlier still
  has to be replaced by hand once.

## [1.16.0] - 2026-12-30

### Added
- Edits not yet written are no longer lost without a word: refreshing, turning a page, sorting,
  filtering, running the statement again, closing the tab or disconnecting asks first when a grid is
  holding any. Closing the window itself still does not ask.
- A bar under the grid says how many changes are waiting, with **Discard**, **Review** — each old value
  beside the new one — and **Apply**.
- With nothing saved, the start page reads a pasted connection string (`postgres://`, `mysql://`,
  `sqlite://`, `sqlserver://`, `oracle://`, `mongodb://`, `redis://`) and opens the connection form
  filled in, or starts one from the engine you pick.
- A query result says how long its statement took.

### Changed
- The menu bar is now one `☰` button. Its menus that opened nothing are gone.
- A table's name, environment and toolbar share one line, and rows are 24 px instead of 28, so more of
  the table is on the screen.
- Icons on the bars are grey, leaving colour to the tree and the column headers. `Connected` is said
  once, as `1 of 2 connected`; the pill appears only when a connection is not open.
- White text on buttons and on the focused cell is easier to read in the dark theme.

### Fixed
- Opening a SQLite file no longer asks for a password, and its row in the tree shows the file's name
  instead of `:0`.
- A connection's name in the tree is no longer cut short to make room for its address.

## [1.15.0] - 2026-12-30

### Added
- Find in a cell's value: `Ctrl+F` in the Cell Editor, or its new **Find** button, searches the `Raw`,
  `JSON` and `Document` views with the SQL editor's own panel, and replaces where the value can be
  written. **View Value**, the Record panel's JSON and a query plan's JSON answer to `Ctrl+F` too.
- The Cell Editor of a query result can be moved above, below, left of or right of the grid, by its
  buttons or by dragging its grip, as a table tab's already could. Both keep the same side.

### Changed
- The Cell Editor opens wider when it is beside the grid, so the column's name is not squeezed out.

## [1.14.1] - 2026-12-29

### Changed
- New User fills the whole tab, with a title, `Cancel` and `Create User`, instead of appearing in the
  panel under the user list where it was easy to miss.
- A new MongoDB database no longer comes with a `data` collection nobody asked for. The first
  collection is optional; left blank, the database is kept in the tree until you add one or close the
  connection, because MongoDB does not store an empty database.

### Fixed
- A MongoDB connection that names a secondary of a replica set no longer refuses every write with
  `not primary`: it moves to the primary when it opens. Where the primary cannot be reached it still
  reads, and a write says what is wrong. A read-only connection stays on the secondary.
- `New User…` in the tree opens the form for a new user, not just the list.

## [1.14.0] - 2026-12-29

### Fixed
- A query over a large table no longer waits for rows it is not going to show. It used to stop at its
  row limit and then sit while the driver read the rest of the table and threw it away.
- The strip under the toolbar keeps moving while a query runs on a machine with animation effects
  turned off, where it used to stand still and look like a frozen window.

### Changed
- A query has no row limit: the Limit dropdown and its option are gone, and every row a statement
  returns is read. A `LIMIT` in the statement is what bounds one.
- The first rows of a query appear while the rest are still arriving, the strip counts the seconds and
  the rows, and Stop keeps the rows that had arrived.

## [1.13.3] - 2026-12-29

### Fixed
- Reading rows with very long values — a thousand rows of large JSON, say — no longer freezes the
  window or takes gigabytes of memory. A value over 4 KB is sent to the grid as its beginning and
  read whole when it is viewed, edited, copied or exported.

### Changed
- A click on such a value selects it instead of opening a one-line box over it; `Enter` opens it in
  the Cell Editor.

## [1.13.2] - 2026-12-25

### Fixed
- A script of several statements reports the rows all of them changed, instead of "0 rows affected"
  for one such as `BEGIN; UPDATE …; COMMIT;`.
- A typed `BEGIN`, `COMMIT` or `ROLLBACK` is now a real transaction, the same one the Transaction
  button opens. On PostgreSQL each statement after a typed `BEGIN` used to commit on its own, so
  `ROLLBACK` undid nothing.

## [1.13.1] - 2026-12-24

### Fixed
- The SQL editor no longer jumps up and down while a statement with a mistake in it is being typed: the
  messages have a line of their own under the editor, which is always there.
- On Windows the title bar is dark when the app is, instead of following the system's theme.

## [1.13.0] - 2026-12-23

### Added
- The SQL editor marks a mistyped column written without its table too — `SELECT totl FROM orders` —
  when every table it could belong to is known and none has it. `Ctrl`+click on such a column opens
  the table that holds it. Oracle gets the links but not the warnings.
- An update button at the right of the command bar, drawn only while a new version is published. The
  app checks when it opens and every six hours; on Windows the button downloads the update and turns
  into **Restart to update**, which installs it and opens the new version. On macOS and Linux it opens
  the release page.

### Fixed
- Checking for updates no longer fails with a 403 on a network whose readers share one address, such as
  an office: it no longer uses the GitHub API and its hourly limit.
- A failed update check says why under the message.

## [1.12.0] - 2026-12-23

### Added
- The SQL editor marks a table or a column that does not exist, and suggests the name that was
  probably meant. It checks tables, columns behind a table or alias, and the columns an `INSERT` lists
  or a `SET` assigns; it is a warning and never stops a run.
- `Ctrl`+click or `F12` on a name in the SQL editor opens the table or the view it stands for, or goes
  to where an alias or a `WITH` name is declared.
- `F2` in the SQL editor renames an alias or a `WITH` name everywhere its statement uses it, and
  refuses where that could change what the statement means.

### Fixed
- Refresh shows the tables and columns a migration added without reconnecting: it re-reads
  everything already opened beneath the row it was asked on, and the editor's completion with it.
- On PostgreSQL, running a `SELECT *` again after a migration no longer fails with
  "cached plan must not change result type".

## [1.11.0] - 2026-12-14

### Added
- A query tab with text in it is kept when it closes — newest first, 30 at most — and
  `Ctrl+Shift+T` or File → Reopen Closed Query opens the newest again.
- The sidebar has a **History** section beside Connections, listing closed query tabs and the newest
  statements run; a press opens a query tab and runs nothing.
- `New Query` heads the right-click menu of an open connection's rows, from the connection down to
  a table, and opens the tab in that row's namespace.
- A connection with a single database — or a database with a single schema — opens straight
  through to its `Tables` folder.

### Changed
- The grid's page size is a labelled dropdown (`100 / page`: 50, 100, 500, 1,000, Custom…, All
  rows…) in place of the gear; `All rows…` asks first when the table is large, and the page box shows
  `/ N` pages.
- The window has one arrangement: the Activity Rail and Connection Hub layouts and their picker in
  Options are gone.
- The Options dialog no longer carries the line under its title.

## [1.10.2] - 2026-12-11

### Fixed
- The `Connected` pill no longer stays green after the server or the network has gone away. Every
  open connection is pinged every fifteen seconds, when the window regains focus, and at once when a
  statement fails for lack of a server; one that does not answer shows `Connection lost` in red,
  with the reason on hover and in the bottom bar, and goes back to `Connected` once it answers again.

## [1.10.1] - 2026-12-11

### Added
- A `×` at the end of the Record panel's header shuts it, as the DDL panel's does.

### Changed
- The Record panel's Form view is back to one labelled box per field — the name, type, `PK`,
  `changed` and `NULL` above the value — keeping the tick for a boolean and the calendar and `Now`
  buttons for a date or a time.
- A new app icon: `vibe` over `db`, cream and orange on black. It is drawn from `build/appicon.svg`
  by `node build/appicon.mjs`, which writes `build/appicon.png` and `build/windows/icon.ico`.

## [1.10.0] - 2026-12-11

### Added
- A search box at the top of a table's `Column` panel narrows the list to the matching column names;
  `All` then shows or hides only the columns listed.
- A `Format` button on the Cell Editor's JSON and Document views and on the Record panel's JSON view
  lays the value out again. JSON that does not parse is left as typed, and a line under the view
  says what is wrong and where — also as soon as typing breaks it.

### Changed
- The Record panel's JSON view is the Cell Editor's: keys coloured apart from values, a fold arrow
  beside every object and array, and long lines wrapped. A JSON column is shown as the object it
  holds rather than as one escaped string, and a large number inside it is never rounded.
- The Record panel's Form view is laid out like a row of the grid: a column of field names beside a
  column of value cells. A boolean is a tick, and a date, time or timestamp has a calendar and a
  `Now` button beside it.

## [1.9.0] - 2026-12-11

### Added
- `Record` is back on a table's toolbar, shut until pressed: a panel showing the focused row whole,
  as a form or as JSON, edited with Apply and Discard as the Cell Editor is, and moved to any side of
  the grid by its own four buttons or by dragging its grip.
- A pill on the top bar of every layout says whether the connection in front is open —
  `Connected`, `Connecting…`, `Failed to connect` or `Not connected`.
- An `All` box at the top of a table's `Column` panel shows every column, or hides all but the
  first.

### Changed
- The statement on the line under a grid can be selected with the mouse and copied, not only by
  its copy button.
- Vibe DB names itself `Vibe Db` to MySQL (`program_name`) and PostgreSQL (`application_name`) as
  well as MongoDB (`appName`), so any process list — this app's or another tool's — shows which
  connections are its own.

### Removed
- The translucent window and its Opacity slider in Options → General, which did not work reliably.
  The window is always opaque.

## [1.8.2] - 2026-12-11

### Fixed
- A translucent window shows on Windows 10: there, with no Acrylic to draw, the whole window is
  faded to the Opacity slider's value, and both the switch and the slider apply at once.

## [1.8.1] - 2026-12-11

### Changed
- A table's `DDL` opens as a panel beside the grid instead of a dialog, and moves above, below, left
  or right of it the way the Cell Editor does — by four buttons in its header, or by dragging its
  grip to an edge. It can be open together with the Cell Editor.
- The filter bar under a table's toolbar is hidden while no condition or sort is in force.
- A bolder, larger app icon that reads clearly in the taskbar and the title bar.

## [1.8.0] - 2026-12-11

### Added
- The Server Monitor's process list says what each connection connected with: `Program` and
  `Client` on MySQL, `Application`, `Client Host` and `Connected` on PostgreSQL, `Driver` on MongoDB,
  and `Library` on Redis 7.2 and later.
- A `DDL` button beside `Transaction` in every layout's table toolbar.
- In the Classic layout each tab wears its environment's chip and its connection's colour, names its
  connection where another one holds a tab of the same title, and a line under the strip names the
  tab in front in full.
- A translucent window, with an opacity slider, in Options → General (Acrylic on Windows 11,
  vibrancy on macOS); turning it on or off takes a restart.
- The Cell Editor moves above, below, left or right of a table's grid — by four buttons in its
  header, or by dragging its grip to an edge.

### Changed
- MongoDB's process list holds idle connections as well, as rows whose `State` is `idle`.
- The Connection Hub strip no longer has its own `DDL` button; the table toolbar's is the one.
- A toolbar toggle that is on is drawn with an accent border and tint, and the table toolbar's
  labels and glyphs are drawn at full strength.

### Removed
- The Record panel and its toolbar button.

## [1.7.0] - 2026-12-11

### Added
- `Delete Schema` on a PostgreSQL or SQL Server schema in the tree.
- The tree — with the rail or the hub's tiles beside it — moves to either edge of the window in all
  three layouts, by a button or by dragging it; the hub's console drawer moves under or beside the
  work area the same way.

### Changed
- A connection's tooltip, on a hub tile or a tree row, leads with its name.
- A table tab opens with the Record panel showing, and remembers when it was shut; the filter chip
  bar is drawn with nothing in force too.

### Removed
- The Connection Hub's environment-coloured frame around the window.

## [1.6.0] - 2026-12-11

### Added
- Three window layouts to pick between in Options, with a record panel, filter chips, a hub strip and
  a console drawer.
- A start page for an empty work area.
- A data search box in place of the connection banner.

### Removed
- The command palette and its search boxes.

### Changed
- The README is rewritten with screenshots of the app.

## [1.5.1] - 2026-12-07

### Fixed
- Grid edits never apply a change twice, nor a draft to another key; the Cell Editor stages what was
  typed and lays JSON out losslessly.
- A manual transaction stays open past the press that began it.
- A read-only connection refuses whatever is not vouched for as a read.
- A lost connection is said plainly, never as "0 rows affected".
- A scheduled job never fires twice for one moment, and a running job stops cleanly when the app closes.
- A prompted password is kept, a stale MCP session is redialled, and preferences move into a file.
- Closing a tab stops its running statement or search; closing a session leaks no pool and never hangs
  the window.
- A designer's and a definition's unsaved draft stays with its tab; text typed while Format was on its
  way is kept.
- SQL Server string literals are written as `N'…'`; Oracle's empty value is read as the null it is.
- Explain's prefix never turns a statement into `EXPLAIN ANALYZE`.
- mysqldump's names go after `--`, and an engine's own tools refuse a proxied connection.
- Buckets draw only the latest listing; an object key with a leading slash is sent as it is.
- A workbook's inflated parts are bounded and a broken string table is refused.
- The installer download is given minutes rather than thirty seconds.

## [1.5.0] - 2026-11-12

### Added
- `vibe-db mcp`: an AI agent reads a ticked connection, read-only, through the app's own methods.

## [1.4.1] - 2026-11-12

### Added
- A portable Windows ZIP beside the installer.
- A release can be started from the Actions tab without pushing a tag.

## [1.4.0] - 2026-11-12

### Added
- Follow a foreign key from a table tab; the header names the referenced table beside its arrow.

## [1.3.0] - 2026-11-04

### Added
- The active tab is kept in view; F5 / Ctrl+R refreshes it.

### Changed
- Releases and the Homebrew Cask are published from this repository.

## [1.2.2] - 2026-09-11

### Fixed
- NULL cells can be edited, and filters pick type-aware defaults.

## [1.2.1] - 2026-08-24

### Fixed
- A drag in the grid picks cells, never the words inside them.

## [1.2.0] - 2026-08-24

### Added
- A strip and a running cat say a run is working.

### Changed
- The Execute and Format keys move into tooltips.

### Fixed
- A run takes as long as the server allows.
- Every column opens wide enough for its own header.

## [1.1.3] - 2026-08-21

### Fixed
- An empty result is represented as a list.

## [1.1.2] - 2026-08-21

### Changed
- Paging and scrolling in bucket views.

## [1.1.1] - 2026-08-21

### Added
- Drop files onto a bucket to upload them.

### Fixed
- The application is called "Vibe DB" everywhere.

## [1.1.0] - 2026-08-21

### Added
- S3-compatible object storage.
- Metric history in the server monitor.

## [1.0.10] - 2026-08-18

### Changed
- Documents are handled and rendered better in the value viewer.

## [1.0.9] - 2026-08-18

### Added
- MongoDB infers field types and counts documents faster.

## [0.1.8] - 2026-08-14

### Fixed
- The updater offers a published release whose version differs, not only a higher one.

## [0.1.7] - 2026-08-14

### Added
- The first public build: MySQL, PostgreSQL, SQLite, SQL Server, Oracle, MongoDB and Redis; table
  tabs, query tabs, the schema designer, diagrams, triggers, routines, materialized views, sequences,
  events and partitions; manual transactions, accounts, the server monitor and the profiler; snippets,
  read-only connections, proxies, automatic updates, and Windows, macOS and Linux builds.

[Unreleased]: https://github.com/khanhsnd/vibe-db/compare/v1.12.0...HEAD
[1.12.0]: https://github.com/khanhsnd/vibe-db/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/khanhsnd/vibe-db/compare/v1.10.2...v1.11.0
[1.10.2]: https://github.com/khanhsnd/vibe-db/compare/v1.10.1...v1.10.2
[1.10.1]: https://github.com/khanhsnd/vibe-db/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/khanhsnd/vibe-db/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/khanhsnd/vibe-db/compare/v1.8.2...v1.9.0
[1.8.2]: https://github.com/khanhsnd/vibe-db/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/khanhsnd/vibe-db/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/khanhsnd/vibe-db/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/khanhsnd/vibe-db/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/khanhsnd/vibe-db/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/khanhsnd/vibe-db/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/khanhsnd/vibe-db/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/khanhsnd/vibe-db/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/khanhsnd/vibe-db/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/khanhsnd/vibe-db/compare/v1.2.2...v1.3.0
[1.2.2]: https://github.com/khanhsnd/vibe-db/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/khanhsnd/vibe-db/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/khanhsnd/vibe-db/compare/v1.1.3...v1.2.0
[1.1.3]: https://github.com/khanhsnd/vibe-db/compare/v1.1.2...v1.1.3
[1.1.2]: https://github.com/khanhsnd/vibe-db/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/khanhsnd/vibe-db/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/khanhsnd/vibe-db/compare/v1.0.10...v1.1.0
[1.0.10]: https://github.com/khanhsnd/vibe-db/compare/v1.0.9...v1.0.10
[1.0.9]: https://github.com/khanhsnd/vibe-db/compare/v0.1.8...v1.0.9
[0.1.8]: https://github.com/khanhsnd/vibe-db/compare/v0.1.7...v0.1.8
[0.1.7]: https://github.com/khanhsnd/vibe-db/releases/tag/v0.1.7
