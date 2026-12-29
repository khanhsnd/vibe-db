# Errors across the bridge

A Go `error` reaching JavaScript degrades to a bare string. `internal/app/errmap.go` therefore
serialises every error as a JSON envelope (`code`, `message`, `field`, `detail`), and
`frontend/src/bridge/errors.ts` rehydrates it into a typed `AppError`.

**Never return a raw error from a bound method — wrap it with `wrapError`. Never match on message
text in the UI; switch on `code`.**

A new failure mode needs a `domain` sentinel, a mapping in `errmap.go`, an entry in the
`ErrorCode` union, and a row in the table below. `errmap_test.go` guards the JSON contract the
frontend depends on.

| Code | MySQL | PostgreSQL | MongoDB | Redis |
|---|---|---|---|---|
| `INVALID_PROFILE` | Validation failed; `field` names the offending input. It is also what a request that is well-named but not well-formed answers with — an export in a format nobody offers, or a foreign key naming a different number of columns on each side | as MySQL, plus a missing `database` | as MySQL. A missing `user` is *not* one of them: a server started without access control takes no credentials at all | as MySQL, plus a `database` that is not a number — a Redis database is numbered and not named. A missing `user` is not one of them either |
| `INVALID_NAME` | A schema change arrived with a blank identifier; `field` says which — `table`, `column`, `column type`, `new column`, `index`, `index column`, `database`, `view`, `routine`, `foreign key`, `referenced table`, `referenced column`. Every identifier is quoted on its way into a statement, so having one is the only rule left to enforce above the server. It is also what a `snippet` saved with no name answers with, that being the one thing here that names something the *app* keeps rather than something a server does — see [features/snippets.md](features/snippets.md#failing) | as MySQL | as MySQL, with `collection` and `field` in place of `table` and `column`. Nothing is quoted into anything here — a name reaches the server as a *value* — so having one is the only rule there ever was | — (nothing here is declared, so there is no identifier to arrive blank) |
| `BAD_CREDENTIALS` | errno 1045 / 1698 | SQLSTATE 28P01 / 28000 | code 18 / 11, or 8000 from a hosted cluster; also a handshake failure, which arrives as a connection error carrying no code and is read from its text | `NOAUTH`, `WRONGPASS` or `NOPERM`, which is the first word of the server's own line; also `ERR invalid password`, which carries no such word and is read from its text |
| `UNKNOWN_DATABASE` | errno 1049 | SQLSTATE 3D000 | — (a database that is not there reads as one holding nothing, which is the server's own answer) | `ERR DB index is out of range`. The set is fixed when the server starts, so a seventeenth database is impossible rather than missing |
| `UNKNOWN_SCHEMA` | — (a MySQL database *is* its schema) | SQLSTATE 3F000, which PostgreSQL raises for DDL against a missing schema; a *read* through one is 42P01 below | — (a MongoDB database holds its collections directly) | — (a Redis database holds its keys directly) |
| `UNKNOWN_TABLE` | errno 1146, or no columns in `information_schema` | SQLSTATE 42P01, or no rows in `pg_attribute` | code 26 (`NamespaceNotFound`), from a command against a collection that is not there. A *read* is not one of them: `find` over a missing collection answers with no documents, and inventing an error the server does not raise would be inventing one | any table but `(All Data)`: a database holds one key space and there is nowhere else for a table to be. Also a key that expired between being listed and being edited |
| `UNKNOWN_DEFINITION` | no row at all from `SHOW CREATE`. A row whose `Create …` column is NULL is *not* one of them — that is a definition the account may not read, which is `UNSUPPORTED` saying so, and not one that is missing | no row from `pg_get_viewdef` or `pg_get_functiondef` for that name and identity argument list. SQL Server's is no row in `sys.sql_modules`, Oracle's no row in `all_source` or `all_views`, SQLite's no row in `sqlite_master` | — (a MongoDB view is not declared by a statement, so asking for its definition is `UNSUPPORTED` rather than missing) | — (a key space is not declared either) |
| `UNKNOWN_ACCOUNT` | no row in `mysql.user` for that name and host — an account there being the pair, so a name alone finds nothing | no row in `pg_roles`. SQL Server's is no row in `sys.server_principals`, Oracle's no row in `dba_users` or `dba_roles` | `usersInfo` answering with no user for that name and database | no line in `ACL LIST` for that name |
| `QUERY_CANCELLED` | Stop was pressed, or the run context was cancelled | as MySQL, plus SQLSTATE 57014 | as MySQL | as MySQL |
| `TLS_UNSUPPORTED` | `mysql.ErrNoTLS` | pgx refusing a TLS-less server | — (the driver has no opportunistic mode: TLS is on or it is not, so there is nothing to fall back from) | — (as MongoDB: TLS is on or it is not) |
| `INVALID_PROFILE` on `tlsMode` | A certificate file named under a mode that never opens one. A file the app quietly ignores is a reader believing they have configured something, so it is refused instead | as MySQL | as MySQL | as MySQL |
| `SQL_ERROR` | Any other server rejection; `message` is its own wording, `detail` the errno | the same, `detail` the SQLSTATE | the same, `detail` the server's own *name* for the failure — `NamespaceExists` — or its number where it sent none. It is also what a command **this side** could not read answers with, under the code `SHELL`: nothing was sent anywhere, but the wording is still the only useful thing to show | the same, `detail` the **first word** of the server's line — `WRONGTYPE`, `BUSYKEY`, `NOSCRIPT` — that being where Redis puts a class. It is also what this side answers with when nothing was sent at all: `SHELL` for a command it could not read, `VALUE` for JSON it could not read back into a value, `SAMPLE` for a value the grid could only sample, and `SCANLIMIT` for a key space too large to order |

**An object store's four codes are further down**, with the ones that do not vary by engine, because
a store is not an engine: `UNKNOWN_BUCKET`, `UNKNOWN_OBJECT`, `FORBIDDEN` and `SERVICE_REFUSED`.

`domain.StatementError.Code` is a string for exactly that last row: MySQL numbers its errors,
PostgreSQL gives a SQLSTATE like `42P01`, MongoDB gives a name like `NamespaceExists`, and Redis
puts a word at the front of the line — `WRONGTYPE Operation against a key holding the wrong kind of
value`.

**`UNSUPPORTED` is not a failure.** It is a thing the engine has no concept of — a foreign key on
MongoDB, a primary key other than `_id`, a stored routine — and it is its own code so the UI can say
so plainly rather than drawing it as something the reader could retry. It comes from
`domain.UnsupportedError`, which names *which* thing. The alternative is worse: letting the server
reject the request reports a design decision as a server failure.

| Code | Cause |
|---|---|
| `UNSUPPORTED` | The engine has no such concept. `message` names it: `a foreign key`, `a primary key other than _id`, `a stored routine`, `changing the type of _id`, `dropping _id`, `cloud identity authentication on MongoDB`, `explaining <method>` — and on Redis `creating a table: a Redis database holds one key space and nothing else`, `an index: a Redis key is the index`, `changing the type of a key`, `editing a stream`, `SELECT: the database a tab reads is the one it was opened on`, `searching a key space by regex` |

**A script reports a rejection as a message rather than as a failure.** One statement fails the way
it always has, so the output panel shows the server's wording where the reader is looking; but a
script's statements before the rejected one did run, and throwing would hide that. `QueryAPI.Run`
therefore puts the same `code` and `message` a throw would carry into the failing
`StatementOutcome` and returns the run — see [features/query-tab.md](features/query-tab.md).

**A mapped code keeps the server's wording in `detail`.** Both adapters wrap the sentinel with the
engine's own message rather than replacing it, because the sentinel says *what kind* of thing was
missing and only the server says *which name* it went looking for — and on PostgreSQL that name has
been folded to lower case unless it was quoted. `errors.Is` still reaches the sentinel through the
wrapping, so the `code` the UI switches on is unchanged.

The rest do not vary by engine. Everything below `TLS_NOT_VERIFIED` is raised above the driver
layer, and the three transport rows are mapped once in `neterr.Map` — which is above the driver layer
too, and is why an **object store** answers those three identically without sharing a line of code
with an adapter.

| Code | Cause |
|---|---|
| `TABLE_NOT_EDITABLE` | Cell edit or row delete attempted on a table with no primary key, or with only part of one supplied — `sqlkit.EditableKeys` refuses both, MongoDB included, where the key is always `_id` |
| `VALUE_GONE` | A long value asked for, written or exported after the rows it belonged to left the screen. Refresh the rows and try again — see [features/long-values.md](features/long-values.md) |
| `ROW_GONE` | A cell edit or a row delete whose key named no stored row: somebody changed or removed it since the page was read. **MongoDB only**, and not because the other engines cannot lose a row but because this is the one engine that will not say so — an `UpdateOne` or a `DeleteOne` matching nothing is a success on the wire, so the adapter reads the *matched* count and answers this. It is the matched count and not the modified one: writing a value the field already held is not a missing row |
| `EMPTY_STATEMENT` | Run requested with nothing the splitter could find a statement in — whitespace, semicolons, or comments alone |
| `EMPTY_SNIPPET` | A snippet saved with a blank body. Its own code rather than `EMPTY_STATEMENT` because nothing was being run: a library entry with no body is a name the reader would reach for and get nothing back from, and it is answered under the box it was missing from — see [features/snippets.md](features/snippets.md#failing) |
| `TRANSACTION_ACTIVE` | `Begin` while this connection is already holding a transaction open. The menu greys the item out, so it is reached by typing a second `BEGIN` — see [features/transaction.md](features/transaction.md#failing) |
| `NO_TRANSACTION` | `Commit` or `Rollback` with nothing open on this connection. Also what a second `Commit` answers, a transaction being over the moment it ends however it ends |
| `TRANSACTION_ELSEWHERE` | On PostgreSQL, a statement aimed at another database than the one the open transaction was begun in. Nothing was sent: a PostgreSQL connection reaches one database, and running it there would touch a table of the same name in the wrong one — see [features/transaction.md](features/transaction.md#failing) |
| `FILE_UNREADABLE` | A file on *this* machine could not be read: Execute SQL File pointed at a path that has gone, one this account may not open, or one whose bytes are not the encoding it was read as. Nothing was sent to a server, and it is answered in the dialog that picked it — see [features/console.md](features/console.md#execute-sql-file) |
| `HOST_UNREACHABLE` | Dial failed (refused / no route). On MongoDB it is also every way the driver fails to *select* a server — a replica set with no primary, a name that does not resolve — which is one answer because a reader fixes all of them in the same box |
| `NOT_PRIMARY` | A write reached a **secondary** of a MongoDB replica set — code 10107, or 13435 for a read — and only the primary takes one. The connection is fine and reads go on working. A read-write connection [follows a secondary to its primary](features/replica-set.md) when it opens, so this is a primary this machine could not reach, one that stepped down since, or a read-only connection |
| `CONNECTION_LOST` | **A connection that was open has been cut** — the server closed it (MySQL's `wait_timeout` on an idle connection, a restart, a kill), the network or a bastion dropped it. It is read off what the socket says rather than off any engine's wording: an EOF where a reply should have been, a reset, a broken pipe, a socket already closed, `database/sql`'s `ErrBadConn` once it has given up on a fresh connection, and the two drivers' own words for it — MySQL's `invalid connection`, pgx's `conn closed`. It is **not** `HOST_UNREACHABLE`, which is a sentence about the host: this one was reached a moment ago. What the reader needs is the two things the message says — the statement **may or may not have run**, nothing on this side can tell which, and an open **transaction is gone**, the server having rolled it back. So `Rollback` on such a connection answers success and `Commit` does not — see [features/transaction.md](features/transaction.md). The next statement runs on a fresh connection out of the pool; nothing reconnects silently *inside* a statement that already failed. An object store's download is still retried on it, a cut connection being exactly what a retry is for |
| `TIMEOUT` | **The server did not answer.** A dial that never completed, or a short read that did not come back inside its own clock — a catalogue list, a page of a table, a status read. It says what it means: something that should take milliseconds took seconds |
| `RUN_DEADLINE` | **This app stopped waiting**, which is not the same failure and so not the same code: a clock *this* side set ran out while the server was still working, and the statement may well be running on the far side — nothing here can say whether it finished, so it is never something to retry blindly. It is the honest answer to a question a reader had to ask out loud: a long `SELECT` that came back as `TIMEOUT` sent them to check a server that was perfectly fine. A **run the reader can Stop has no clock at all** now, so this is what is left where one still fires: a table page (15 s), a schema change (30 s), a routine call, a run with no run id. Which engine's words it arrived in does not matter — four of them report a cut-off statement as a timeout and PostgreSQL reports it as `57014`, the same code its *own* `statement_timeout` uses, so `stopped` reclassifies both, and only while our context is what expired. See [features/query-tab.md](features/query-tab.md#how-long-a-run-is-given) |
| `TLS_NOT_VERIFIED` | Certificate chain or hostname did not verify |
| `PROFILE_NOT_FOUND` / `SESSION_NOT_FOUND` | Stale id from the frontend |
| `PASSWORD_NOT_FOUND` | Nothing stored in the credential store |
| `TUNNEL_FAILED` | The bastion could not be dialled at all — refused, no route, no such host |
| `TUNNEL_CREDENTIALS` | The bastion refused the user, the key, or the pass phrase; also a key file that cannot be read, and an agent that is not running |
| `TUNNEL_HOST_KEY` | The bastion is not in `known_hosts`, or the key there is not the one it presented. The one failure of the three that may mean something is *wrong* rather than mistyped, which is why it is its own code |
| `TOKEN_UNAVAILABLE` | A cloud identity this machine could not produce a token from. Nothing was sent to a database, so it is not a rejection; `detail` names the variable to set or the command to run |
| `PROXY_FAILED` | The proxy could not be reached, or would not open the connection it was asked for — refused, no route, a SOCKS reply that is not success, an HTTP status that is not 200. It is raised before the far side has been reached at all, whether that far side is a database or a bastion — see [features/connections.md](features/connections.md#proxy) |
| `PROXY_CREDENTIALS` | The proxy refused the user and password: `407 Proxy Authentication Required`, or a SOCKS5 authentication the server would not take. Its own code because the reader answers it in a different box from the one above |
| `READ_ONLY` | This app refused to send something because the connection was opened **read-only**. Nothing reached the server, so there is nothing to retry and it is not a rejection; `detail` is the statement's own keyword — `DELETE`, `TRUNCATE` — or the change that was held back, such as `dropping a column`. See [features/read-only.md](features/read-only.md) |
| `TOOL_NOT_FOUND` | One of the engine's **own** programs is not on this machine — not on the `PATH`, and not in the folder the app was pointed at. `field` names which of the two, and the reader answers it with `Locate…` on the dialog that raised it. Nothing was run — see [features/tools.md](features/tools.md#finding-the-program) |
| `TOOL_FAILED` | One of those programs ran and ended badly. `message` is **its own last line**, because mongorestore knows why it refused a document and this app does not; `detail` is the program and the status it exited with. The whole of what it printed is in the dialog's Message Log rather than in the error |
| `TASK_NOT_FOUND` | A scheduled job that is no longer in the file — deleted in another window, or since the list was drawn. Nothing fired, and the reader answers it with `Refresh` — see [features/automation.md](features/automation.md) |
| `TASK_RUNNING` | `Run Now` on a job that is already going. It is a wait rather than a mistake: the two runs would write the same file, so the second is refused instead of started. **A job that fails while it runs is not one of these** — that is an outcome, kept in the job's own history rather than thrown |
| `UNKNOWN_BUCKET` | An **object store** does not hold that bucket, or these credentials cannot see it — the two being indistinguishable from here, and the service saying `NoSuchBucket` either way. The reader answers it in the connection's Bucket box or in the tree — see [features/object-storage.md](features/object-storage.md) |
| `UNKNOWN_OBJECT` | That object is no longer there: somebody removed it since the listing was drawn. It is what every 404 that is not a missing bucket reads as, because a service that answers 404 with an empty body is still saying the key is not there |
| `FORBIDDEN` | The key is **accepted** and the request is not allowed. It is deliberately not `BAD_CREDENTIALS`: telling a reader to check their password when their password is fine sends them to the wrong box, and a key that may read one bucket and not list them is the ordinary arrangement in an organisation |
| `SERVICE_REFUSED` | An object store read the request and said no. It is `SQL_ERROR`'s counterpart for something that is not a statement: `message` is the service's own sentence and `detail` its own code — `EntityTooLarge`, `NoSuchUpload`, `RequestTimeTooSkewed` (which is nearly always this machine's clock). A service that is briefly unwell or asks to be slowed down is **not** this: it is retried, five times with a doubling wait, and only reaches a reader if it is still refusing — see [features/object-download.md](features/object-download.md) |
| `INTERNAL` | Anything unmapped; `detail` carries the original message |

**The three tunnel codes and the two proxy codes are raised before the database is reached at all.**
The tunnel's come from `internal/sshtunnel` and the proxy's from `internal/netproxy`, and both read
their library's own *message* to tell a rejected credential from a hop that never came up, because
neither `x/crypto/ssh` nor `x/net/proxy` offers a code to switch on. It is the same trade an engine
adapter makes with an errno: the text is the library's and not anything a reader typed, and what the
UI switches on is still the code it produces.

**A profile with both hops reports whichever one failed**, and never the wrong one: a proxy that will
not carry the connection to the bastion is a `PROXY_FAILED`, because the bastion was never spoken to
— see `sshtunnel.dialBastion`, which hands the outer hop's failure back untouched.

**The other two are `driver/mongo` and `driver/redis`**, for the same reason. A MongoDB handshake
that fails at authentication arrives wrapped in a connection error whose type carries nothing to
switch on, so `authWordings` reads it; a Redis server with `requirepass` set answers `ERR invalid
password` or `ERR Client sent AUTH, but no password is set` depending on its age, and `ERR` is not a
class. All three are *adapters* reading a library's or a server's text. The UI still never does.
