# Architecture

Ports and adapters, with a strictly one-way dependency rule:

```
internal/app  ->  session / profile / secret / prefs / history / snippet / transfer / compare / backup  ->  internal/driver | internal/objectstore  ->  internal/domain
```

**Two ports sit at that third level, not one.** `internal/driver` is a database and
`internal/objectstore` is a bucket, and neither has heard of the other: a store has no catalogue, no
statement and nothing that is a row, so there was nothing to add to the first that would not have
been empty on every engine. What they share is what is *below* them and what carries them —
`internal/domain`, `internal/tlscert`, `internal/neterr`, `internal/sshtunnel`, `internal/netproxy` —
which is exactly the set of things that are not about a database. See [buckets full of
objects](#buckets-full-of-objects).

- **`internal/domain`** — `ConnectionProfile`, `Validate()`, sentinel errors. Pure; imports nothing
  of ours. Business rules live here, not in the API layer.
- **`internal/driver`** — the `Driver`/`Session` interfaces plus a `Registry` keyed by engine.
  `driver/mysql`, `driver/postgres`, `driver/sqlite`, `driver/sqlserver`, `driver/oracle`,
  `driver/mongo` and `driver/redis` are the adapters; `driver/sqlkit` is what the five SQL ones
  share, and `sqlkit.Lex` alone is what all seven do.
- **`internal/app`** — the Wails boundary and the only package bound to JavaScript. Speaks `dto.go`
  wire types, never domain types, and maps every error to a stable code (see
  [errors.md](errors.md)).
- **`internal/mcp`** — the Model Context Protocol over stdio, and nothing about a database: JSON-RPC
  in, JSON-RPC out, and a list of tools it is handed. `internal/app/mcp.go` hands it tools whose
  bodies are bound methods, so an agent is a second caller of the API the window calls rather than a
  second way into a session. See [features/mcp.md](features/mcp.md).
- **`internal/history`** — the statements the reader has run, so one can be found and run again.
  A port with `List` / `Append` / `Clear` and a `jsonfile` adapter, exactly as `profile` is. `Append`
  is its only write besides `Clear`, because what a log holds after one more statement — newest
  first, one entry per statement, capped — is `domain.Remember`'s rule and not a caller's.
- **`internal/longvalue`** — the values too long to cross the bridge, held packed for as long as
  their rows are on screen — see [features/long-values.md](features/long-values.md).
- **`internal/snippet`** — the statements the reader has **named**, which is `history`'s opposite
  number: history is a record of what ran, and this is a library somebody built. Same shape — a port
  with `List` / `Save` / `Delete` and a `jsonfile` adapter — and the same division of labour: which
  entry a name replaces, how a rename lets go of the old one, and the order the list comes back in are
  all `domain.SaveSnippet`'s rule and not a caller's. **Nothing in it reads a body.** A snippet is not
  split, laid out, checked or lexed on its way in or out; it becomes a statement only when the editor
  it is put into runs it. See [features/snippets.md](features/snippets.md).
- **`internal/jsonstore`** — one JSON document on disk: read whole, written whole, and put in place
  by a rename, so a crash mid-write leaves the document that was there rather than half of a new
  one. `File[T].Update` does the read-change-write under one lock — held across **processes** as
  well, on a `.lock` file beside the document, because `vibe-db mcp` writes the same history the
  window does — and writes nothing if the change
  fails, which is how a rejected delete leaves the file alone. The connection profiles, the query
  history and the snippet library are each one of these, which is why none of the three adapters
  spells atomic writing out.
- **`internal/sshtunnel`** — a database connection carried over SSH. It knows nothing about
  databases: it dials a bastion and hands back a function that opens connections *from* it, which is
  exactly the shape `driver.Dialer` has, and is why neither engine adapter has ever heard of SSH.
  Nothing is listened on locally — there is no forwarded port to collide with anything, and the
  address the engine asks for is resolved on the far side. It is the one package in the app that
  reads an error's *message*, because `x/crypto/ssh` gives no code to switch on; see
  [errors.md](errors.md).
- **`internal/netproxy`** — a database connection carried through a SOCKS5 or an HTTP proxy. It is
  the same shape `sshtunnel` has and for the same reason: it hands back a function that opens
  connections *through* the proxy, which is what `driver.Dialer` is, so no adapter has heard of a
  proxy either. It holds no connection of its own — both protocols are negotiated per connection —
  so there is nothing to keep alive and nothing to close, which is the one way it differs from a
  tunnel. **It is the outer hop**: where a profile has both, the bastion is dialled through it. It is
  the third package that reads an error's *message*, `x/net/proxy` giving no code to switch on; see
  [errors.md](errors.md).
- **`internal/cloudauth`** — the password for a connection that authenticates by a cloud identity
  rather than by something the reader knows: an RDS IAM token, signed here with SigV4 from the
  machine's AWS environment, and a Google OAuth access token from its application default
  credentials. Nothing here is ever stored — a credential good for a quarter of an hour is not a
  secret worth keeping — and no SDK is pulled in for either: one is a documented signing algorithm
  and the other is a documented token exchange.
- **`internal/tlscert`** and **`internal/neterr`** — the certificate files a profile names, and what a
  failure that happened before any protocol was spoken means. Both lived in `sqlkit` until an object
  store needed them, which is the moment "what does not vary by engine" turned out to have a wider
  answer than "what does not vary by SQL engine": a root certificate and a timeout read identically to
  a bucket. Neither knows what is at the far end.
- **`internal/sigv4`** — AWS Signature Version 4 and nothing else. **No SDK is taken for it**, for the
  reason `internal/cloudauth` takes none for a token exchange: it is a documented algorithm over a
  canonical request. Two callers sign different things with it — `cloudauth` signs a *URL* whose query
  carries the signature, because an RDS token is a presigned request handed over as a password, and
  `objectstore/s3` signs a *request*. One key chain, so a signature that works in one place cannot be
  spelled differently in the other.
- **`internal/objectstore`** — a bucket full of objects, and `internal/driver`'s sibling rather than one
  of its adapters. See [buckets full of objects](#buckets-full-of-objects).
- **`internal/transfer`** — the file formats a table travels as, and nothing about either end of the
  journey. See [carrying a table to a file](#carrying-a-table-to-a-file).
- **`internal/compare`** — the difference between two tables, and nothing about how either was read.
  Both sides arrive already read — the columns, indexes and constraints a driver reported, and its
  rows as `[][]*string` — and what comes back is those same facts *paired*, one entry per thing
  compared. It sits where `transfer` sits and for the same reason: a diff is a rule about data
  rather than a wire format, and it is worth being able to test without a server. **Nothing in it is
  matched by position** — a field by its name, a row by its key — because a column inserted in the
  middle would otherwise report every column below it as changed. See
  [comparing two tables](#comparing-two-tables).
- **`internal/backup`** — where a database's backups live on this machine, and nothing about what is
  in one. A backup is a file of statements under a header line, so this package makes the folder,
  names the file, reads that one line back and lists what is there; the statements are the driver's
  and running them back is the session's. It sits beside `transfer` and for the same reason: a shelf
  of files is a rule about this machine rather than about a server. See
  [backing a database up](#backing-a-database-up).
- **`internal/fonts`** — the font families the host machine has, read from the Windows font registry
  (both the machine-wide hive and the reader's own, since a per-user install is registered only
  there). Bound through `SystemAPI`, the one API that answers about the *machine* rather than about a
  server. It returns no error: a list that cannot be read is not a failure a reader can act on, and
  the picker falls back to the families the stylesheet ships with.
- **`frontend/src/bridge`** — the only frontend directory permitted to import `frontend/wailsjs/**`.
  Wails regenerates those bindings on every build, so wrapping them once keeps a signature change
  to a one-file fix.

## Adding a database engine

Add `internal/driver/<engine>` implementing `driver.Driver` and `driver.Session`, translate its
native errors to `domain` sentinels, add the engine to `domain.Engine` and to `ENGINES` in
`frontend/src/bridge/connections.ts`, and register it in `internal/app/app.go`. Nothing between
those two ends should need to change — if it does, an abstraction leaked.

**MongoDB is the proof of that.** It is not a `database/sql` adapter, has no SQL, no declared columns
and no foreign keys, and adding it changed nothing in `app`, `session`, `profile`, `secret`, `history`
or `jsonstore` beyond one registry line and one new failure code. What it *did* need is set out in
[a section of its own](#the-document-store) below.

**Redis is the harder proof.** A document store still has collections to name and documents to read;
a key-value store has neither, and the port took it anyway — one registry line, one `domain.Engine`,
four capability flags on the frontend's `EngineInfo`, and **no new failure code at all**. Nothing in
`app`, `session`, `transfer` or `compare` knows it exists. See
[the key-value store](#the-key-value-store).

**SQLite, SQL Server and Oracle are the cheap proof, which is the point of the other two.** Three
engines landed as three adapters, one registry line each, three `domain.Engine` values, three rows
in the frontend's `ENGINES`, and **no new failure code and no new bound method**. What they cost
`sqlkit` is a set of flags and nothing else — see [the five SQL engines](#the-five-sql-engines).

Reach for `internal/driver/sqlkit` before writing anything: row scanning, result-column
reflection, statement classification, **the lexer** and everything written over it — script
splitting, **laying a script out**, **reviewing it** — source parsing, identifier and string
quoting, **the reads and writes of rows** (`sqlkit.Data`), **the DDL statements the engines spell the
same way** (`sqlkit.DDL`) and **holding a manual transaction open** (`sqlkit.Txn`) are all there
already.

Two things that used to be in it are now **above** the driver layer, and the move is worth knowing
about: `tlscert.Config` builds a `*tls.Config` from a profile's certificate files and `neterr.Map`
says what a pre-protocol failure means. Neither is about a database — a root certificate and a
timeout read identically to an object store — so both are packages of their own that `internal/driver`
and `internal/objectstore` are each handed the answer from.

**`sqlkit.Lex` is the one place a script is read character by character.** Splitting, formatting and
reviewing are all written over its tokens, so what counts as a string, a comment or a `$tag$` body
is settled once per engine instead of three times — and a fourth thing built on it inherits that for
free.

### The five SQL engines

**An adapter is its catalogue reads, its error map, how it is dialled, and a `Dialect`.** That is
the whole of it: `sqlkit.DDL` supplies the schema changes, `sqlkit.Data` supplies the reads and
writes of rows, and `sqlkit.Txn` supplies the whole of `driver.Transaction` — none of them is
overridden except where an engine genuinely differs in *shape* rather than in spelling. A
transaction has no spelling at all here, `BEGIN` being `database/sql`'s to send, and its
one `Dialect` flag only *recognises* a typed one — see [transaction.md](features/transaction.md#where-it-lives).

| Part | What varies |
|---|---|
| how it is dialled | MySQL registers a dialler and a TLS configuration **globally by name** before its DSN can refer to them, and deregisters them with the session (`transport.go`). PostgreSQL sets them on a parsed `pgx.ConnConfig`. SQL Server and Oracle build the driver's own connector and put both on it, as the MongoDB adapter does — nothing is written as text only to be parsed back. SQLite dials nothing and **refuses a tunnel** rather than quietly opening a local file instead |
| `errors.go` | errno → sentinel (MySQL, SQL Server), SQLSTATE → sentinel (PostgreSQL), `ORA-` number → sentinel (Oracle), result code → sentinel plus one text read for the name that is not there (SQLite) |
| catalogue reads | `information_schema`, `pg_catalog` for `format_type`, `sys.*` three-part, `all_*`, and — SQLite alone — the *pragmas*, which it exposes as table-valued functions |
| a view's, a routine's or a trigger's **definition** | `SHOW CREATE …` (MySQL), `pg_get_functiondef`, `pg_get_viewdef` and `pg_get_triggerdef` (PostgreSQL), `sqlite_master.sql`, `sys.sql_modules` (SQL Server), `all_source` and `all_views` (Oracle). It is a *read* wherever the engine will answer, exactly as `CreateStatements` is; where one answers with the body alone the `CREATE` in front of it is the adapter's to spell. It is also the one thing run **inside** its namespace rather than named into one (`DDL.Pin`), its body being the reader's text. See [features/definitions.md](features/definitions.md) |
| what a routine **takes** | `information_schema.parameters` (MySQL, SQL Server), `pg_proc` unnested beside its identity arguments (PostgreSQL), `all_arguments` (Oracle). It is a catalogue read like a table's shape, and the call itself is `sqlkit`'s alone — see [features/routine-run.md](features/routine-run.md) |
| a stored default | MySQL reports the **value** and only marks an expression `DEFAULT_GENERATED`, so a text literal is quoted on the way in (`defaultExpression`). Everywhere else it is already an expression — including SQLite's, which is the text of the declaration, and Oracle's, which is a `LONG` and therefore cannot be trimmed in the query that reads it |
| levels above a table | one pool and `USE` (MySQL, SQL Server), a pool per database (PostgreSQL), one pool and `ALTER SESSION SET CURRENT_SCHEMA` (Oracle), one pool and one namespace (SQLite) |
| `ddl.go` | what is left after the Dialect: a rename that is a *procedure* rather than a clause (SQL Server), a key whose constraint name has to be read first (PostgreSQL, SQL Server, Oracle), and what an engine has not got at all (SQLite, Oracle) |
| `database.go` | a namespace with a character set (MySQL), an object with an owner and a template and a locale (PostgreSQL), a collation and an extended property (SQL Server), and **nothing to make** (SQLite, Oracle) |
| `plan.go` | `EXPLAIN` and `EXPLAIN FORMAT=JSON`, `EXPLAIN (FORMAT JSON)`, `EXPLAIN QUERY PLAN`, `SET SHOWPLAN_ALL ON`, and `EXPLAIN PLAN FOR` followed by a read of `plan_table` |

Everything else is a flag. There are about thirty of them on `Dialect` now and each says one fact —
where a page's bounds go, whether an index is dropped by its own name, what an empty insert is
spelled as — which is what keeps a fifth engine from being a fifth speller. The reader-facing list of
which engine sets what is [features/engines.md](features/engines.md).

**Two of those flags are worth naming here**, because they are the ones that changed a structure and
not a string. `NamespaceIsBoth` says a name carries the database *and* the schema, which is what
lets SQL Server read every database from one pool where PostgreSQL needs one each.
`KeepsColumnAsDeclared` says a column cannot be altered at all, so `AlterColumn` spells **nothing** —
and because an empty list is already what "this engine has no concept of that" means in
`AlterStatements`, the SQLite adapter needs no override for either half of it.

**A third is a flag holding statements rather than a fact about one.** `Starters` is the skeleton a
reader begins a new declared object from, seven strings per engine, and it is on `Dialect`
for the reason everything else here is: a body is *grammar* — `BEGIN … END`, a language-tagged
string, `AS`, `IS`, and for a trigger a `FOR EACH ROW` one engine has not got at all — so a template
in a component would be a component spelling a statement. It runs nothing; what a Save runs is the
reader's own buffer, which one speller previews whole. Three of those seven are blank on most
engines, a starter that is empty being how a `Dialect` says this engine has no such object at all:
a materialized view, a sequence and an event.

**A fourth is where a trigger diverges from every other object.** `TriggerOnTable` says a trigger
belongs to its *table* rather than to the schema, so PostgreSQL alone drops one by naming both and
gives its own name no namespace at all — and `TriggerName` and `TriggerTable` are the two spellings
that follow from it, SQL Server's trigger statements taking two parts where the rest of that adapter
takes three.

It is not only SQL's. `sqlkit.Shell` is a `Dialect` carried by the MongoDB adapter **for the lexer
alone**: where a command ends, what a string is and what a comment is are the same questions in a
document store's shell, so they are answered by the same code rather than by a second scanner. Nothing
else in `sqlkit` is meant for it — see [the document store](#the-document-store).

`BackslashEscapes` is on there, and it is the one flag on `Shell` that is not merely a fact about the
shell's grammar: it is also a fact about **this app's own renderer**. `mongo.quote` spells an embedded
double quote `\"` — JavaScript's escape, and JSON's, which is why what it writes can be pasted into
either — so a lexer reading that quote as the *end* of the string would cut every value holding markup
in half and read the rest of it as code. What reaches the reader would then be a `Format` that changed
the value rather than the whitespace, which is the one thing `Format` promises never to do.

**`driver.Text` is the half of an engine that needs no connection**: `Split`, `Format`, `Review`.
It hangs off the `Driver` rather than off a `Session`, because a reader lays out and is warned about
a script whether or not anything is dialled — `sqlkit.Dialect` is the whole implementation, and both
adapters return theirs from one line.

**Four things happen above the adapters, before any of them is handed anything**, because none of
them varies by engine: the profile is validated, the hops that carry the connection are stood up, a
cloud password is minted, and a read-only profile is wrapped. All of them are in
`session.Manager.Open`. Whatever carries the connection arrives at the adapter as one
`driver.Dialer` and the token as an ordinary `driver.Credentials.Password`, so no adapter knows
either exists. The tunnel then lives exactly as long as the session and is closed after its pools,
since every pool is carried over it.

**The hops are stood up outermost first**, and that order is the whole of what having both means: a
proxy is how this machine reaches the network, so the *bastion* is dialled through the proxy and the
database through the bastion. What the adapter is given is the innermost of them — the tunnel where
there is one, the proxy where there is not, and nil for a direct connection. See
[features/connections.md](features/connections.md#proxy).

**A read-only profile is wrapped once and the whole app is then handed the wrapper**, so its schema,
its accounts, its monitor and its rows are all the guarded ones and there is no second seam a change
could go round. What is refused is `domain.Access.Refuses` — the same `Hazard` the confirmation rule
reads, answered with "not at all" rather than with "are you sure", and refusing as well whatever the
reviewer could not vouch for as a read (`ReviewedStatement.Reads`, answered from a list of reads per
grammar) — and a typed statement is decided
by the engine's own `driver.Text.Review`, so the guard and the editor's warning cannot disagree. See
[features/read-only.md](features/read-only.md).

`driver.Schema` is the DDL half of a session, and `sqlkit.DDL` supplies the part of it that does not
vary: an adapter embeds it, hands it one `Run(ctx, database, statement)`, and writes only the
statements above plus its catalogue reads. `Run` is also where the adapter's pool choice and its
error map live, so nothing in `sqlkit` has to know about either. DDL takes no arguments to bind — a
type, a default, an access method and a referential action reach the statement verbatim, and only
identifiers are quoted and only free text (`Dialect.QuoteString`) is written as a literal. On SQL
Server that literal is `N'…'` (`NationalStrings`): a plain `'…'` is in the database's code page, and
on a collation that is not UTF-8 every character outside it would reach the server as `?`.

**A statement the UI shows is asked for rather than spelled twice.** The New Database dialog's SQL
Preview calls `CreateDatabaseSQL`, which is exactly the list `CreateDatabase` runs, so what is shown
and what runs cannot drift; a SQL export calls `RowStatements` for the same reason. Each returns
`[]driver.DatabaseStatement` or `[]string` rather than one string, because a create is several
statements and some of them — an extension — can only be run inside the database just made.

**`AlterStatements` is the third of the same arrangement**: it spells a list of `driver.TableChange`
as the statements that would make them and runs none of them, so a migration shows the reader what
its Apply will do rather than a description of it. Every kind on that list has a *run* beside it on
the same interface, and both go through one speller on `sqlkit.Dialect`, so the two cannot drift.
Spelling needs no connection and raises no error: a change an engine has no concept of contributes
**nothing**, and the run of it is where `domain.Unsupported` is answered.

It answers with a **list** per change rather than a statement, because on one engine a change *is*
two statements: a default on SQL Server is a constraint with a name of its own, so an altered column
there carries its type and its nullability and the default follows. An engine that spells nothing
contributes nothing, which is how SQLite says it cannot alter a column at all.

Every statement of it lives on `Dialect` behind a flag, which is the form every difference between
the engines takes — `RestatesColumn` and `RestateClause` (`MODIFY COLUMN` and `MODIFY` against one
`ALTER COLUMN` action per fact), `SeparatesDefault`, `MethodBeforeTable`, `IndexIsObject`,
`QualifiesIndexName`, `IndexTableIsBare`, `DropsIndexOnTable`, `ForeignKeyIsConstraint`,
`ColumnCommentInline` and `CommentsOnObject` (a description of a column is a clause of it or a
statement of its own), and `Partitions`, whose three values are the three grammars for naming one
piece of a table — see [features/partitions.md](features/partitions.md). What is left
in an adapter's `ddl.go` is what genuinely cannot be shared: the catalogue reads, `SetPrimaryKey`
where the old key's constraint name has to be *read* before it can be dropped, and the rename that
is a procedure rather than a clause.

**A dump is those two methods and nothing else.** `CreateStatements` is its structure half and
`RowStatements` its data half, and both are the driver's because only the engine knows how it
declares a table and quotes a value. The one difference between them is that a declaration has to be
*read*, so an engine that can answer for itself is **asked** rather than described: MySQL's whole
dump is one `SHOW CREATE TABLE`, storage engine and charset and constraints included, which no read
of `information_schema` puts back together, and SQLite's is exact — the file *stores* the statement
that made each object. PostgreSQL has no such statement — `pg_dump` is another program — so it
describes the shape the tree already reads, through the same `Dialect`; the one thing a description
has to translate rather than copy is a `serial`, which is an `integer`, a sequence and a default
reading from it, and would otherwise name a sequence the dump never created. SQL Server and Oracle
are described too, and Oracle deliberately: `DBMS_METADATA.GET_DDL` would answer, but with the
storage as well as the shape. MongoDB writes `createCollection` and a `createIndex` per index, and
nothing about the fields, because a collection declares none. `internal/app/dump.go` owns only the
file: it opens it, asks for those statements, and **streams** the rows into it batch by batch, so a
dump of a million rows costs one batch of memory.

**`RowStatements` is one method and not five.** A SQL export, the data half of a dump and every mode
of an import are the same question asked with different `driver.RowWrite`s: an export is `WriteAppend`
with a batch of one, and an import is whichever mode the wizard picked with a batch of two hundred.
What varies by engine is on `sqlkit.Dialect` and nowhere else — the verb (`INSERT IGNORE` on MySQL,
unchanged elsewhere), the clause after the values (`ON DUPLICATE KEY UPDATE` against `ON CONFLICT (…)
DO UPDATE SET`), whether the conflicting columns are named at all, and whether several rows may share
one statement, which on Oracle they may not. **Two engines have neither clause**, so a row that may
already be there is written a row at a time instead: an insert guarded by `WHERE NOT EXISTS`, with an
update in front of it for an upsert. Both SQL Server and Oracle have a `MERGE` and neither uses it —
a `MERGE` is a page of syntax to say what two ordinary statements already say, and one of the two
spends that page arguing about which source the rows came from. MongoDB writes its own:
`insertOne`/`insertMany`, and `updateOne` with `upsert` for a merge, because a document store's merge
is a *command* and not a clause.

Two rules about it are not the driver's and must not migrate there. **A row with nothing to find it by
matches nothing** — `WHERE 1 = 0`, and a filter no document satisfies — because the alternative is a
`DELETE` with no `WHERE`. And **whether the run has to be answered for first is `domain`'s**:
`ImportHazard` is the third grammar for one rule, beside `StatementHazard` and `MongoHazard`.

## Who may do what

`driver.Security` is the third half of a session, beside `Schema` and `Transaction`: the accounts a
server holds, what each of them has been granted, and the changes that alter it. `internal/app` owns
five bound methods and no rules; everything below follows the same three the rest of this codebase
does.

**One speller.** `sqlkit.Auth` spells every account statement there is, and what differs between five
SQL engines is a **flag** on `sqlkit.Dialect` — whether an account carries a host and is therefore
two string literals rather than a name, whether a login is a separate object from a user, which
words a grant's `ON` clause takes, whether the engine has a third verb. An adapter that wrote a
`GRANT` of its own would have gone wrong in exactly the way [an adapter writing a
`SELECT`](#the-five-sql-engines) has. MongoDB and Redis touch none of it: an account there is made by
a **command**, and each writes its own `Security` the way each already writes its own `Format`.

**A preview is the run.** One `[]driver.AccountChange` goes to `AccountStatements` to be spelled and
to `ApplyAccountChanges` to be run, which is [rule 13](../CLAUDE.md#rules-that-must-not-be-broken)
applied here. It bends in exactly one place and on purpose: a **password is never spelled into a
preview**, because the preview is what goes on a screen, into the History Log and into a saved
history. The speller takes it as an argument, so the two still come from one function — see
[features/accounts.md](features/accounts.md#the-password-and-why-the-preview-is-not-quite-the-statement).

**What is dangerous is a `domain` rule.** `domain.GrantHazard` is the fifth grammar for one rule, and
it says the thing worth saying: a grant that named nothing is *unfiltered* in the sense a `DELETE`
with no `WHERE` is, so it is confirmed on a laptop as well as on production. The frontend receives
that answer beside the statements and never re-derives it.

**A privilege list is a read wherever the server will answer.** MySQL's `SHOW PRIVILEGES`, SQL
Server's `sys.fn_builtin_permissions`, Oracle's `system_privilege_map` and Redis's `ACL CAT` are all
the server enumerating what it understands; PostgreSQL's are a fixed list because that engine
enumerates them nowhere. It is the same choice `driver.Source` makes about a definition, for the same
reason: a list this app decided on is a list that goes stale one server version later.

## What a server is doing

`driver.Monitor` is the fourth half of a session, beside `Schema`, `Security` and `Transaction`: the
processes a server is running, what it has counted, what it was started with, and the two statements
that end one of them. `internal/app` owns five bound methods and no rules.

**One speller.** `sqlkit.Watch` spells and runs every kill there is, and what differs between five SQL
engines is a **flag** on `sqlkit.Dialect` — the statement that cancels, the statement that
disconnects, and whether a process is named by two numbers. An engine with no statement for one of
them leaves the flag empty and answers `domain.Unsupported` naming it, which is the same arrangement
`RenameAccountSQL` already has for the account Oracle cannot rename. MongoDB and Redis touch none of
it: both end a process with a **command**, and each writes its own `Monitor` the way each already
writes its own `Security`.

**The reads are each engine's own.** A process list, a status and a variable list are catalogue reads
in the same sense a table list is, so they are the adapter's — `information_schema.processlist` against
`pg_stat_activity` against `v$session` against `CLIENT LIST` — and they answer in the **engine's own
columns**, for the reason [an account list does](#who-may-do-what). Two of them are not name-and-value
pairs at all: PostgreSQL has no `SHOW STATUS`, so its status is `pg_stat_database` with a row per
database, and a document store's is one nested document, flattened onto dotted paths.

**A process id is checked as a number before it is spelled.** A kill binds no arguments, so the id
reaches the statement as text — the one place in this port where a value off the wire would otherwise
be pasted into SQL, and `sqlkit.Watch.supports` is what stands there. Oracle's session is the one
process name that is not a bare number: `sid,serial#`, in a string literal, because a sid is reused the
moment a session ends.

**What is dangerous is a `domain` rule.** `domain.ProcessHazard` is the sixth grammar for one rule, and
it says the thing worth saying: ending the connection *this app is reading on* is **unfiltered** in the
sense a `DELETE` with no `WHERE` is — not a statement that does too much but one aimed at the wrong
thing — so it is confirmed on a laptop as well as on production. Which row that is comes from the
driver, read from a second scalar question beside the list (`CONNECTION_ID()`, `pg_backend_pid()`,
`@@SPID`, `CLIENT ID`, `whatsmyuri`), and it says *one of ours* rather than the only one: a session
holds a pool. See [features/monitor.md](features/monitor.md).

**A chart is that same server read a fifth way.** `ServerMetrics` is a read of its own rather than a
filter over the status, because on three of these engines the numbers are not in one catalogue —
PostgreSQL keeps its sessions in `pg_stat_activity` and its counters in `pg_stat_database`, SQL Server
keeps its bytes in `dm_io_virtual_file_stats` — and it is **one** read because a session count from
one moment drawn beside a rate from another would be two servers on one screen.

What is fixed is the **four panels** (`domain.MetricPanel`: sessions, traffic, queries, throughput)
and what is the engine's own is every series inside them, which is `ProcessList`'s arrangement and is
here for a sharper reason: MySQL counts bytes on its own sockets and PostgreSQL counts pages off the
disk, so a vocabulary insisting the six were one number would be this app inventing a fact. What a
series is *called* is the adapter's, exactly as a column heading is, and it is what says which of the
two a traffic chart is showing. Whether a number has been adding up is the driver's to say as well
(`domain.MetricKind`) — a gauge and a counter sit side by side in one status list — and the frontend
turns a counter into a rate by dividing by the interval between two readings, never by a clock of its
own, which is why the moment of a read is stamped where the read happened. A counter this server's
version has not got is **left out** rather than sent as a zero: a flat line and a line the server will
not draw are opposite answers. See [features/metrics.md](features/metrics.md).

## What a server already ran slowly

`driver.Profiler` is the fifth half of a session: the statements a server recorded as slow, how that
recording is set, and the statements that change it. It is `Monitor`'s arrangement applied to the
half hour between "in flight" and "counted since startup" — `internal/app` owns four bound methods
and no rules.

**One speller.** `sqlkit.Profile` spells and runs every change to the recording, and what differs
between five SQL engines is a **flag** on `sqlkit.Dialect`: what turns it on, what turns it off, what
moves the threshold, what throws it away, and whether the threshold is kept in seconds. Empty is a
thing the engine has not got, answered by `domain.Unsupported` naming it — `Watch`'s arrangement
exactly, down to `exec` asking the open transaction before it reaches for a pool. MongoDB and Redis
touch none of it, each writing its own the way each already writes its own `Monitor`.

**The reads are each engine's own, and they are six different catalogues.** `mysql.slow_log`,
`pg_stat_statements`, `sys.dm_exec_query_stats`, `v$sqlarea`, `system.profile`, `SLOWLOG GET` — one
row means a *run* on two of them and a *statement* on the rest, which is why the columns are the
engine's own and why the pane never claims to compare two servers.

**What a reader takes away is spelled by the driver.** A slow log records the statement and the
database it ran in *apart*, so a row's `SlowQueryRef.Runnable` puts them back together as something
that will run elsewhere — and entering a database is a `Dialect` flag (`EnterDatabaseSQL`) because
MySQL switches with a statement, SQL Server needs its batch separator after one, Oracle enters a
schema, and PostgreSQL has no such statement at all. `Complete` says it would run as it stands: two
engines record only what they normalized, and their copy opens with comment lines saying which
placeholders to fill in. That is also why MySQL is read from its slow log rather than from
`performance_schema`'s digest — a digest is not a statement any server would take back.

**A threshold is checked as a number before it is spelled**, for the reason a process id is: a
`SET GLOBAL` binds no arguments.

**What is dangerous is a `domain` rule.** `domain.ProfileHazard` is the seventh grammar for one rule:
turning the recording on or off is a **write** — it sets a global that outlives the connection — and
throwing away what was recorded is **destructive**, in the sense a `TRUNCATE` is. Neither is ever
unfiltered: there is nothing here to aim. See [features/profiler.md](features/profiler.md).

## Buckets full of objects

`internal/objectstore` is the second port at the driver's level, and it is there because the first one
would have had to be bent to hold it: a bucket has no catalogue, no namespace, no statement and
nothing that is a row, so a `driver.Session` for one would have been forty methods answering
`domain.Unsupported`.

**The port is deliberately small and low.** A `Store` is the **protocol and nothing else** — sign a
request, list a page, read a range, write a part — and everything a reader actually asks for is
written **once above it**:

| Above the port | What it is |
|---|---|
| `walk.go` | every object under a prefix, handed over one at a time as the pages arrive |
| `search.go` | that walk with a predicate, and the prefix the *service* can be narrowed by |
| `download.go` | one object in parallel ranges, resumed from what a previous attempt got through |
| `upload.go` | one file in parts, aborted at the service if it fails |
| `folder.go` | a prefix deleted or copied in the batches the protocol takes |
| `queue.go` | every transfer the app has been asked for, bounded and reported |
| `paths.go` | a key made safe to be a path on this machine |

That is `sqlkit.DDL`'s arrangement applied to a service instead of to five SQL engines, and it is what
keeps a second provider from becoming a second downloader.

**There is one adapter, and one is the honest number.** AWS S3, MinIO, Cloudflare R2, DigitalOcean
Spaces, Wasabi, Ceph and Google's interoperability endpoint all speak the same protocol, so what looks
like seven services is **one speller and a preset**: `domain.StoreProvider` decides an endpoint,
whether the bucket is named in the host or in the path, and what a region means to a service that has
none. A second adapter here would mean somebody had shipped a genuinely different protocol, not a
different company.

**No SDK is taken.** The REST API is documented, the signature is documented (`internal/sigv4`), and
the answers are six XML documents written out by hand in `s3/wire.go`. That is
`internal/transfer`'s decision about a spreadsheet and `internal/cloudauth`'s about a token, applied
where it saves the most: an S3 SDK is a large fraction of a binary and a dependency tree to keep.

### The rule everything else follows from

**An object's bytes never pass through a bound method.** They go from the socket to the file and back,
a fixed buffer at a time, so a forty-gigabyte download costs what a hundred-megabyte one does. What
crosses the bridge is a *number* — how far it has got — which is the same constraint that made a
streamed read of a table push its rows as events, taken one step further: here not even the events
carry data.

It has three consequences worth stating, because each is a thing this app deliberately does not do:

- **A preview is a byte range**, never the object. Half a megabyte of a four-gigabyte log, and the
  panel says so out loud.
- **A folder download is a walk**, streamed into the queue, so a million objects cost a page of names
  and start moving before the listing has finished.
- **A copy is one request naming both keys**, so moving a hundred gigabytes between two buckets costs
  none of the reader's bandwidth and is not a transfer at all.

### What a bucket makes expensive, and the one thing a service will answer

A listing can be narrowed exactly one way — *the key begins with these characters* — which is the same
bargain [the key-value store](#the-key-value-store) strikes with its glob. Everything about how this
feature performs follows from making the service do that wherever it can:

- **Browsing is a folder at a time.** A listing asked for with a delimiter answers with the prefixes
  it found and the objects directly inside, so a folder is one request whether the bucket holds forty
  objects or forty million. That is why a prefix is **not a node of the tree**: a tree of them would
  be a listing per branch, and a bucket has no bottom.
- **A search hands its literal front to the service** (`PruneTo`) and streams the rest past without
  keeping it. A match that ignores case gives that up rather than returning a listing that is missing
  rows, keys being case sensitive at every service there is.
- **There is no index and there will not be one.** An index of somebody's bucket is a copy of their
  data, stale from the moment it is written and wrong in the one way that matters — it would answer
  confidently about an object that is no longer there.

### The same three arrangements as everywhere else

**What is dangerous is a `domain` rule.** `domain.ObjectHazard` is the eighth grammar for one rule, and
the three actions that name **nothing** — delete a folder, empty a bucket, drop a bucket — are
`unfiltered` rather than merely destructive, so they are answered for on a laptop as well as on
production. `internal/app` computes the whole matrix once per session (eight actions, one hazard each,
one environment) and the frontend never re-derives it.

**A read-only connection is wrapped once.** `session.readOnlyStore` is `readOnly`'s counterpart and is
much simpler, because an object store has **no statement to review**: a `Put` writes and a `List` does
not, so the classification is the method itself.

**No secret is in the profile.** A secret access key is in the credential store under the profile's
id, a bastion's pass phrase under `<id>:ssh`, a proxy's password under `<id>:proxy` — and a profile
signing in with the machine's own AWS identity reads the environment at the moment of connecting and
stores nothing at all.

**The hops are the same two, stood up in the same order.** A proxy is how this machine reaches the
network, so the bastion is dialled through it and the service through the bastion. Nothing in
`internal/objectstore` has heard of either: what it is given is one `objectstore.Dialer`, which is
`driver.Dialer`'s *shape* and not its type.

See [features/object-storage.md](features/object-storage.md),
[features/object-search.md](features/object-search.md) and
[features/object-download.md](features/object-download.md).

## Carrying a table to a file

`internal/transfer` is the file formats and nothing else. It knows no databases: a row here is
`[]*string` — the shape a driver hands rows over in — and `nil` is a NULL in every format that can
tell one from an empty string. What a row *means* to a server is the driver's, and how it is quoted
into a statement is `sqlkit.Dialect`'s.

**Both halves stream.** A `Reader` hands rows over as it reads them and a `Writer` takes them as they
arrive, so an import of a million rows and an export of one each cost a batch of memory rather than a
table's worth — the same bargain `dump.go` already struck.

| | |
|---|---|
| `text.go` | Delimited and fixed-width, one scanner for both. The record delimiter is **detected** — LF, CRLF and CR all end a record — because a file written on one machine and read on another is the normal case and a wrong answer there reads the file as a single row. |
| `json.go`, `xml.go` | An array of objects, and a root of row elements. Neither declares its fields, so they are **inferred from a sample** of the first hundred — the same rule `mongo.fields` follows, and for the same reason. |
| `xlsx.go`, `xlsxwrite.go` | A workbook, written and read by hand. **No dependency is taken**, for the reason `internal/cloudauth` takes none: SpreadsheetML is a documented format and a grid of cells uses a small, well-trodden part of it. What is written is deliberately narrow — inline strings, one sheet, no styles, no shared-string table, which is what lets the writer stream. What is **read** is wider, because a workbook to import is one Excel wrote: shared strings, formula results, booleans, and a number that a style says is a date. |
| `document.go` | HTML and Markdown, written and never read — see [features/transfer.md](features/transfer.md#the-import-and-export-wizards). |
| `encoding.go` | The encodings the whole app reads files as, one list. UTF-8 is `UTF8BOM`: its decoder strips a mark a Windows tool left, and its encoder writes one, which is what makes Excel open a UTF-8 CSV as UTF-8. |

`internal/app/transfer.go` mirrors the format and encoding lists onto the wire so the wizard draws a
list the Go side decides, `import.go` maps a file's fields onto a table's columns and runs what
`RowStatements` builds, and `export_job.go` streams each table into a file of its own.

A table is addressed by a `driver.Namespace` — `(database, schema)` — and how many of its parts an
engine fills is the one structural difference between the SQL adapters. MySQL, SQLite and Oracle
fill `Database` alone, and Oracle's is a *schema*, an Oracle connection having nothing between
itself and one. PostgreSQL fills both and needs a connection pool per database to do it, because a
session cannot leave the database it was opened with. **SQL Server fills both and needs only one
pool**, because its names carry both — `[shop].[dbo].[users]` reaches any database on the server
from wherever the connection happens to be. MongoDB fills `Database` alone and needs one pool for
the *server*, a single connection reading every database on it. See [decisions.md](decisions.md).

## Backing a database up

**A backup is a dump into a folder this app owns, and that is the whole of the design.** It is not a
format: the file holds the statements `Schema.CreateStatements` and `Schema.RowStatements` already
spell, written by `dump.go`'s own `dumpTable`, so there is no second way for a row to leave for a
server ([rule 11](../CLAUDE.md#rules-that-must-not-be-broken)) and no second speller to keep in step.
Restoring is running the file — `runStatements`, which `RunFile` also calls — so nothing about a
restore knows what a backup is either.

What is left is the shelf, and that is `internal/backup`: `<config>/vibe-db/backups/<profile
id>/<database[@schema]>/<yyyymmddhhmmss>.sql`. Every name that reaches a path goes through one
`segment`, so a database called `a/b` is one directory and a profile called `..` is not the parent.

**Nothing here ever writes over a backup.** Every file is made with `O_EXCL` and every name that is
already taken is stepped past — a second backup inside one second becomes `…-2`, a copy becomes
`…-copy` — except a rename, which refuses instead, the reader having asked to move one file and not
to lose another.

**The header is in the file, not in an index beside it.** One line, a SQL comment carrying JSON — the
server, the namespace, the moment, the reader's comment, and which tables it holds — which is what
makes a backup one thing: copied to another machine or dropped in by hand, it still says what it is,
and a listing reads that line alone rather than a gigabyte of inserts. A file with no header still
lists and still restores.

**A restore is narrowed by lines and not by statements.** A second comment above each table names
it, so `backup.Only` keeps the parts the reader picked by *reading lines* — nothing parses a
statement to find out which table it touches, and what is left is still a script for the driver's own
`Split` to read. The header is what the dialog offers the choice from, so the choice costs no read;
`Only` with nothing picked, or over a file holding no markers, answers with the whole text. Both
lines being comments is what keeps this free: the engine's splitter carries them along as the leading
comment of the statement under them, exactly as it has always carried the header.

Which engines have one is a `domain` rule — `Engine.Backups`, true where statements declare a table
and write a row — and the frontend receives its answer as `hasBackups` rather than comparing names.
Everything else is `domain.Unsupported` naming what is missing.

## Running the engine's own programs

`internal/dbtool` is the one place in this app that runs something that is not this app: mongodump
and mongorestore, mysqldump and the mysql client, pg_dump and pg_restore. It sits beside `backup`
in the dependency rule — `app` → `dbtool` → `domain` — and it is not a driver: it opens no
connection, speaks no protocol, and reads not one byte of what the programs write.

**Which pair an engine has is a `domain` rule**, `Engine.Toolkit`, and so is every option the pair
offers: whether a dump has a structure half, whether a restore can drop what is there, whether
either compresses. The dialog draws boxes from those flags, so a box that is not there is a thing
the program has not got rather than one that does nothing.

**What each program is *called* is `command.go`'s and nowhere else's.** The app says "put the rows
back and drop what is there first"; pg_restore hears `--clean --if-exists` and mongorestore hears
`--drop`. It is `sqlkit.Dialect`'s arrangement applied to three programs instead of five engines:
one request, three spellings, no second speller anywhere.

Three rules are the package's and are not negotiable:

- **No secret is ever an argument.** A command line is readable by every process on the machine, so
  a password is written to a file at `0600` and removed the moment the run ends. That is also what
  lets the log open with the command line itself, which is the whole truth about what ran.
- **A program is found, never guessed** — the `PATH`, and the *file* the reader pointed at, kept
  per program in `tools.json`. A folder cannot say which of the things in it was meant, so the
  picker asks for the file, and choosing one sets **that one alone**: filling in its pair from the
  same directory would be a path nobody chose, which is the kind nobody thinks to check when the
  wrong version runs. A chosen file that has gone comes back **not found but still named**, rather
  than falling back quietly to a different copy. Anything else is `domain.ToolNotFoundError` naming
  which of the two, rather than a run that fails with something the shell said.
- **What the program prints is what the reader is shown**, in order, as it prints it. mongorestore
  knows why it refused a document and this app does not.

Two profiles are refused rather than run wrongly, both `domain.Unsupported`: a connection over an
**SSH tunnel**, because that tunnel is an in-process dialer and listens on nothing, so there is no
address to give a child process; and one signing in with a **cloud identity**, whose token is minted
for one connection at the moment it is made. See [features/tools.md](features/tools.md).

## Running a job on a clock

**`internal/schedule` runs nothing.** It is a task, a cadence, and what the last few firings came to
— one JSON document at `<config>/vibe-db/schedules.json`, read whole and written whole like the
profiles and the snippet library. It knows how to take a backup exactly as much as
`internal/history` knows how to run a statement.

What fires is `internal/app/schedule_run.go`, and every one of its four kinds is **a bound method a
button already calls**: `RunBackup`, `RunExport`, `RunToolDump`, and the pair of `Compare` reads. A
backup taken at two in the morning is therefore byte for byte the file `New Backup` writes — there is
no second way to take one, which is [rule 13](../CLAUDE.md#rules-that-must-not-be-broken)'s reason
applied where nobody is watching. Only reads are scheduled: a restore and an import are left out on
purpose, so a [read-only](features/read-only.md) connection carries all four kinds.

**When a task is due is a rule and lives with the task.** `Cadence.Next` is the first moment strictly
after the one given, and `Task.Next` counts from whichever is later — the moment the task was armed,
or the moment it last ran. Arming is what a save, an enable and `Store.Arm` all do, and it is the
whole of why editing a daily two o'clock job at noon does not fire it at noon. A moment that went by
while the app was shut is the reader's own answer (`CatchUp`), acted on **once** when the scheduler
starts, so opening a laptop twice cannot fire a job twice.

`internal/app/scheduler.go` is the clock and owns two things: a ticker, and which tasks are firing
right now. Each due task fires on its own goroutine — a two-hour backup must not be two hours in
which nothing else can fire — and one task may not overlap *itself*, which is also what `Run Now`
is refused by. The tick is half a minute because the finest cadence is a minute.

A firing dials **its own** session from the profile and shuts it afterwards. A session the reader has
open is not borrowed: a job that fired inside somebody's [open transaction](features/transaction.md)
would be one `Rollback` could undo. Nothing is typed, because nobody is there — the credential store
answers, or a token is minted for a cloud identity.

**A firing is an outcome and not an error.** There is no dialog to throw one to, so `doTask` answers
with a word, a summary and a detail, all three kept in the task's own history; only two things are
thrown, and both are the reader pressing something (`TASK_RUNNING`, `TASK_NOT_FOUND`). The third
outcome is `differs`, which a comparison answers with: two sides that have drifted apart is what the
job was asked to notice, and drawing it beside a server that was unreachable would be the wrong
sentence. See [features/automation.md](features/automation.md).

## Comparing two tables

`internal/compare` is the whole of the difference between two tables and knows nothing about how
either was read. `internal/app/compare.go` is what reads them — two shapes, and for the data half
two bounded pages — and hands both to it.

**The left is what the reader has and the right is what they are comparing it against.** `added`
means the right holds it and the left does not; `removed` is the other way about. Nothing in the
package decides which table is which: the caller does, and every word follows from that.

**Nothing is matched by position.** A field, an index and a constraint are matched by *name* and a
row by its *key*, and `pairNames` is the one function all three shapes go through — it walks the
left in its own order and emits whatever the right holds before the next shared name, so a column
added in the middle is drawn in the middle rather than pushed to the end. What comes back is a list
of *pairs*, which is why the two panes drawing it can never fall out of step: they are built from
one list and hold the same rows in the same order, a blank standing where a side has not got the row.

**The key is read from the shapes, before a single row is.** `KeyFor` answers with the primary key
both sides declare, or — where they share none — with every column they share, and it says which
(`Key.Declared`). That matters twice. The reads are **ordered by that key** before they are cut to
the row limit, so a bounded compare compares comparable windows of the two tables rather than two
arbitrary hundreds; and on the fallback nothing can come back `changed`, a row being matched on the
whole of itself, so the reader is told rather than shown "no changed rows" as if it were a finding.

**A comparison is bounded on purpose, and says so.** Both sides are held in memory at once and cross
the bridge as one answer, so there is no `All` here the way there is on a table tab — that read is
*streamed*, and a diff cannot be, needing both sides together. `app.DefaultCompareRows` is the
default and `DataDiff.leftTruncated` / `rightTruncated` are how a window says it was not a table.

Two more rules are the package's and not a caller's. **Only the columns both sides hold are
compared**, and the rest are *named* rather than silently dropped: a value with nothing opposite it
is a difference between two shapes, and the structure half is where that is read. And **a key held
more than once pairs first-to-first**, so two identical rows on one side pair with two on the other
rather than with one twice — which is exactly what an unkeyed table's comparison is made of.

### Making the two agree

A comparison the reader can act on is a *migration*, and it adds nothing to `internal/compare`: the
diff answers what differs, and turning a ticked difference into a change is the frontend's
(`features/compare/migrate.ts`), because only it knows which way the reader pointed it and what they
ticked. What that produces is the same two shapes the driver already takes — a list of
`driver.TableChange` for a shape, a `driver.RowWrite` for rows — and **one list goes to both halves
of the round trip**: `PreviewTableChanges` spells it, `ApplyTableChanges` runs it, so the script the
reader copied is the script that ran. `PreviewRowWrite` and `ApplyRowWrite` are the same pair over
`RowStatements`, which is why a migration's rows and an import's are the same statements.

Two things about applying are deliberate. **It stops at the first failure**, because the order is
what makes a migration work — what is going goes first, what is arriving is made last — so a step
that failed leaves every step after it meaningless. And **there is no transaction around it**:
neither engine can put one around DDL in a way that holds for all of it, MySQL committing implicitly
at every statement. The preview is what protects the reader, which is why it exists.

## Looking for text across a schema

A Find in Schema is **two questions**, and the split between them is the dependency rule in one
feature.

**What the reader's text matches is a `domain` rule.** `domain.TextMatch` is the text, the mode and
the case box, and it spells that one rule three ways: a **LIKE pattern** for the two modes a pattern
can say, a **regular expression** for everything — including those two, translated, for an engine
that has no LIKE — and a **compiled matcher** for the one place the matching happens here rather than
on a server. Nothing about it is an engine's, which is what stops `Contains` meaning one thing of a
row and another of a column name.

**How many rows hold it is the driver's — and so is the read the reader opens.**
`driver.Session.MatchingRows` answers with both (`driver.RowMatches`): the count, and the `SELECT` that
would return exactly the rows counted, spelled from the **same** clause. That is the arrangement
`TableRows.Statement` and `PreviewTableChanges` already have, and it is why a double-click on a hit can
open a query tab without anything outside a driver having spelled a statement. It counts one table's,
because
only the engine knows how to read a column of any type as text and how to quote what it is compared
against: `sqlkit.Dialect.MatchAny` spells the whole clause for all five SQL engines, and the ways
they differ are flags — `RegexIsFunction` (the `REGEXP_LIKE` MySQL, SQL Server and Oracle share,
whose third argument is the sensitivity, against PostgreSQL's `~` and `~*`), `SensitiveCast` and
`SensitiveCollation` (the two ways an engine whose collation ignores case can be made to notice it),
and `WordBoundary` (`\b` against `\y`, where `\b` is a backspace). MongoDB writes its own filter, a
`$regex` per sampled field, because a document store has no LIKE and no quoting at all.

**SQLite answers every mode with an expression, and the expression is Go's own.** Its `LIKE` ignores
case for ASCII and for nothing else, so the Case Sensitive box could only be honoured for half the
alphabet — `MatchesByRegex` therefore sends all four modes down the expression path, and the adapter
registers the `regexp` its grammar names and its library leaves out. It is `regexp.MatchString`, which
is what `domain.Matcher` already compiles for a *name*: on this one engine the rows of a search and
the names of one are matched by literally the same matcher.

**Which names hold it asks no server anything.** A field, an index and a constraint are names
`TableStructure` already answers with, so `internal/app/search.go` reads the shape and asks the
matcher — one table at a time, either way, so a table nobody may read is one row missing from the
answer rather than the end of the search. The whole search is one bound method with one deadline and a
`StopSearch`, for the reason a read of every row has one: how long a schema takes is the schema's
business and not this side's.

## The document store

`internal/driver/mongo` is the first adapter that is not a `database/sql` one. Three things about it
are genuinely different, and everything else is the same adapter every other engine is.

**A collection declares no fields.** What a catalogue read answers for a table, `fields` infers from
the documents themselves: the first `sampleDocs` of the collection, unioned, `_id` always among them
because every document has one. It is a *sample* and says so — a field appearing in none of them is
not drawn until a read that returns it is. It reads the **keys** and never the documents: an
aggregation asks the server for each document's field names and their `$type`, whose aliases are the
same list `typeNames` spells, so a collection of megabyte documents answers a question about column
names in a few kilobytes. That matters most where it is least visible — opening a database samples
every collection in it for the editor. A **bounded** read then merges the documents it actually
returned into that list, so nothing a page holds goes unshown; a **streamed** read cannot, its header
having crossed the bridge before its first batch. See `documents.go` and [grid.md](grid.md).

**A filter is a document, not a clause.** `filter.go` builds a `bson.D`, so there is no quoting in the
package at all: a name and a value reach the server as *values*, and nothing a reader typed can be
read as anything else. It refuses what `sqlkit.Dialect.Where` refuses and for the same reasons — a
field the collection has never held, an operator this side does not know, half a `BETWEEN`.

`coerce` is what stands where a SQL engine's own cast stands, and it reads a value three ways in one
order that matters. The **field's own type** first, so `36` against an `int` is a number and against a
`string` is the text of one. Then **the shell's grammar**, so a cell the grid drew as `ObjectId("…")`
can be edited in the notation it was drawn in — without which no document could be addressed by its
own `_id`. And for a field the sample never saw — the first document of an empty collection — the
grammar alone, because there is nothing else to go on and `36` there is the number a reader meant.

What holds the two halves together is that **a cell is drawn in a spelling that carries the whole
value**, `_id` included. Bytes are the one place that has a choice: the `\x…` hex every engine's bytes
arrive as carries no *subtype*, so it is the spelling for the plain one alone and anything with a
subtype is drawn as `BinData(subtype, …)` — a UUID `_id` drawn as bare hex would be read back as plain
bytes and address no document. See `cell` and `binaryData`, and
[features/value-viewer.md](features/value-viewer.md#why-bytes-arrive-as-x) for the hex itself.

**A write that matched nothing is a failure**, and MongoDB is the one engine where the adapter has to
say so: `UpdateOne` and `DeleteOne` report a filter that matched no document as success, so `UpdateCell`
and `DeleteRow` read the *matched* count and answer `ROW_GONE` — see [errors.md](errors.md). Matched and
not modified, a value rewritten as itself being no missing row.

**The verb is a method, not a first word.** `mql.go` reads a whole command — `db.users.find({…})`,
its Extended-JSON-ish arguments and the cursor methods bounding it — over the same tokens
`sqlkit.Lex` produces. It is a *reader of one command* and not an interpreter of a language: there
are no variables, no arithmetic and no control flow, because a client that half-implemented
JavaScript would be a client whose answers could not be trusted. Anything beyond the list `query.go`
understands is written `db.runCommand({…})` and reaches the server verbatim. What a command then
*does* is still a `domain` rule — `domain.MongoHazard`, beside `StatementHazard`, reading a different
grammar for the same answer.

| Part | MongoDB |
|---|---|
| a DSN | none: `options.go` builds the driver's own options, so nothing is written as text only to be parsed back |
| a dialler and a TLS configuration | values on those options, so there is no global registration and nothing to release with the session. Every connection is pinned `Direct`: a profile names one host, and topology discovery could only replace it with the addresses the *server* names — which, through a bastion, a forwarded port or a published container port, resolve on that side and nowhere here |
| `primary.go` | a profile that names a **secondary** — see [replica-set.md](features/replica-set.md) |
| `errors.go` | server code → sentinel, the shape MySQL's is in. Plus a text read for a handshake failure, which carries no code — see [errors.md](errors.md) |
| catalogue reads | the documents themselves, plus `listCollections` and `$collStats`. `TableList` is one read per collection, there being no catalogue table to join against; a `system.` name is the server's own bookkeeping and is not listed |
| a row total | the collection's metadata where the page is **unfiltered**, and a count through the filter where it is not. Walking ten million documents to say how many there are is the read a large collection is given up on, and a page number is not read to the document — see `count` |
| placeholders | none; everything is a value in a document |
| the lexer's dialect | `sqlkit.Shell`: `//` comments, both quotes open a string, no identifier quote to take one of them, and a backslash escapes — the notation is JavaScript and `quote` writes JavaScript's escapes |
| levels above a collection | one pool for the server; a single connection reads every database on it |
| `ddl.go` | a field is not a column, so a change to one is a change to the documents that carry it: `$set` to add, `$rename`, `$unset`, and a pipeline `$convert` to alter. `CreateTable` creates the collection and *only* the collection — see [decisions.md](decisions.md) for why a `$jsonSchema` validator built from the declared fields is a trap |
| `database.go` | there is no `CREATE DATABASE`. A database exists exactly as long as it holds a collection, so making one is making its first — `DatabaseSpec.FirstCollection` — and one made without is a name the session remembers (`declared.go`) until it is given one |
| what it has not got | a foreign key, a primary key other than `_id`, a stored routine, a trigger — a change stream is a *client* watching, not a program the server keeps — a truncate distinct from an empty. Each says so through `domain.Unsupported` rather than being approximated or left to the server to refuse |

## The key-value store

`internal/driver/redis` is the second adapter that is not a `database/sql` one, and it differs from
the first in a deeper place. MongoDB changed what a *row* is; this changes what a **table** is,
because there are none.

**The key space is the table.** A Redis database is one flat namespace of keys, so the adapter
answers `Objects` with exactly one table, called `(All Data)` — the name every other client gives it
— holding one row per key: `Key`, `Type`, `Value`, `TTL` and `Size`. Those five columns are not read
from anywhere and are not inferred from anything: unlike a document store's sampled fields, they are
the same five on every Redis server there has ever been. A table by any other name is
`domain.ErrUnknownTable`, which is the honest answer — there is nowhere for it to be.

**And because that list is fixed, the count comes with it.** The tree draws beside a namespace how
much is in it, which on a table store is what the list already said; here the list is one table and
always will be, so `Objects` carries `KeyCount` — `DBSIZE` — and the badge beside a Redis database is
how many keys it holds. It is read in that same call rather than a second one, so that opening the
folder and being told its size stay one round trip.

**A page is cut from a scan, so the names are held and the values are not.** `SCAN` is a cursor with
no offset and no order, so `keys.go` walks the whole space, **sorts the names**, and only then cuts
the page — because a page cut from an unordered list is a different page every time it is read. The
values of that one page are then fetched in **two pipelines**: one for what each key *is* (its type,
its clock, its cost) and one, which needs the first's answer to know what to ask, for what it holds.
A hundred rows is two round trips rather than four hundred. The walk is bounded at `scanCap` keys and
**says so** rather than showing a window that lies about how big it is.

**A filter is answered here, and a glob is the part of it the server can do.** Redis narrows a read
exactly one way — a glob against a key's name — so `filter.go` takes that glob from the top level of
an `AND` and applies the whole tree to what comes back. A condition inside an `OR` never becomes the
glob: `key begins user OR type is hash` admits every hash in the database, and narrowing the scan by
the first half would hide rows the reader asked for. Nothing in the package quotes anything, for the
reason nothing in the MongoDB one does: a pattern crosses as an **argument**.

**A key's type is what its value is, so the two are written together.** `driver.CellEdit.ValueType` is
that one field: a write of the `Value` column may name the type it is to be written *as*, and
`writeValue` empties the key and refills it — which is the whole of what a Redis key changing type can
mean. It is not two writes because it could not be: a value in the new type's shape is refused by the
old type's parser, and a type change alone has nothing but the old value to re-express. So the `Type`
column is `domain.Unsupported` on its own, and empty `ValueType` means "whatever the key already is",
which is every edit on every other engine.

**A value is JSON, and that is what makes it editable.** A string is itself; the five container
types are spelled as JSON — a list as an array, a hash and a sorted set as objects, in field and rank
order — so what the grid draws is exactly what an edit hands back, and there is no second notation to
learn. A value too large for a row is **sampled and marked**, and the mark is what makes writing it
back fail: an edit of a sample would drop whatever was not shown.

**The sample is the page's bound and not the value's**, which is what `TablePage.Whole` is for: a read
of one key asks for its value as it *is*, and the panel under the grid makes exactly that read. It is
`wholeValue` and not the same commands with a bigger number, because `HSCAN` and `SSCAN` are cursors —
one call of either answers with whatever the server felt like, COUNT being a hint — so `HGETALL` and
`SMEMBERS` are what "all of it" is spelled as. Such a read is one key by construction, so it is a
command per value and no pipeline. It is also why a filter naming exactly one key is **looked up**
(`keyNames`, one `EXISTS`) rather than scanned for: `SCAN` walks the whole space however narrow its
pattern, and reading one value must not cost a walk of a million keys.

**How the reader is shown that key space is the frontend's, and asks the server nothing more.** The
keys group into a tree on the colon, the panel under the grid edits a container member by member, and
the bar over it is two boxes rather than the filter builder — and not one of the three is a second way
into the driver. The tree is a *reading* of the page this side already holds, the members are read out
of the JSON `value.go` wrote and go back as the JSON `parseValue` reads, and the two boxes write the
same `Key contains …` / `Type = …` conditions the builder would have. See
[features/key-space.md](features/key-space.md).

**A command is argv, not a sentence.** `command.go` rebuilds each argument from the tokens
`sqlkit.Lex` already produced — an argument is a *run of adjacent tokens*, since `user:1` is three
tokens and one argument — so there is no second scanner here either. What a command then *does* is
`domain.RedisHazard`, the fourth grammar for one rule beside `StatementHazard`, `MongoHazard` and
`ImportHazard`; `FLUSHDB` is classified **unfiltered** rather than destructive, because it names
nothing and therefore takes everything, and that is the one class answered for on a laptop as well as
on production.

| Part | Redis |
|---|---|
| a DSN | none: `options.go` builds go-redis's own options, for the reason MongoDB builds its driver's |
| a dialler and a TLS configuration | values on those options, so there is nothing registered globally and nothing to release with the session |
| `errors.go` | the first word of the server's message → sentinel, that word being what Redis puts a class in. Plus a text read for a password rejection, which has no class — see [errors.md](errors.md) |
| catalogue reads | there is no catalogue. `SCAN` for the keys, `TYPE`/`PTTL`/`MEMORY USAGE` for each, `DBSIZE` and `INFO keyspace` for the counts, `CONFIG GET databases` for how many databases there are |
| placeholders | none; every argument is a value |
| the lexer's dialect | `#` comments, both quotes open a string, a backslash escapes inside one — which is `redis-cli`'s own grammar |
| levels above a key | a client **per database**, because `SELECT` is connection state and a pool that switched underneath a read would answer from somewhere else |
| statement terminator | a **newline**. A semicolon is read as one too, since every file this app writes ends its statements with one and a reader coming from another tab will type one |
| `ddl.go` | nothing to declare, so nearly all of it is `domain.Unsupported` naming what is missing. `EmptyTable` is `FLUSHDB` and `AlterStatements` spells nothing at all |
| `database.go` | there is none. A server is started with a fixed number of databases and they all exist from that moment — the opposite of MongoDB, where one exists only as long as something is in it |
| a search | `MatchingRows` is a glob over key *names*, case folded into the pattern itself (`[uU][sS][eE][rR]*`) because Redis has no insensitive matching. The two modes a pattern cannot say are refused rather than approximated, and the statement it answers with is `KEYS <glob>` — which returns exactly what it counted |
| what it has not got | a second table, a column, an index, a foreign key, a routine, a view, a trigger, a plan, a database it can make or drop, a truncate distinct from an empty. Each says so through `domain.Unsupported` |

## Two Wails v2 constraints that shaped the design

1. **Bound methods must not take `context.Context`.** Wails exposes it as a real JavaScript
   argument rather than injecting it, which poisons the frontend API. `ConnectionAPI` instead holds
   the startup context (`useContext`, called from `App.Startup`) and derives per-call timeouts. Every
   API that raises one of the host's own dialogs needs that context too, which is why `SystemAPI` —
   which otherwise holds no state at all — embeds `apiContext` for `ChooseFile`.
2. **`frontend/wailsjs/` is generated on every build and is committed**, so a fresh clone
   type-checks without first running a Go build. It is excluded from `tsconfig.app.json`'s
   `include` — TypeScript resolves the `.d.ts` through the `@wailsjs/*` path alias, because
   including the generated `.js` makes `tsc` fail on it.
3. **A bound method's result reaches the WebView as one JavaScript string**, which puts a practical
   ceiling on how much one call may answer with. Anything larger is pushed as events instead: a read
   of every row of a table streams its rows as `app.EventRows` batches, its count as
   `app.EventRowsCounted`, and answers with the columns alone (`app/events.go`, `driver.RowStream`,
   `sqlkit.ScanRows`). Events are the only place the app layer speaks to the frontend without being
   asked, and `bridge/` is still the one side that knows an event's name.

Wails v2 is intentional over v3, which is still alpha. See [decisions.md](decisions.md) for the
rest of the choices that should not be "fixed".
