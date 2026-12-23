# Names the catalogue has not got

[← Features and UI behaviour](../features.md)

A table or a column a script names that is not there is marked while it is being written: a wavy
`--warn` underline under the name alone, the sentence in its tooltip, and the first of them in the
strip above the editor — `No column “totl” in orders. Did you mean total?` **It is a warning and
never an error**: it is another colour from a fault the lexer proved, and it stops no run.

## What is checked

- A **table** after `FROM`, `JOIN`, `UPDATE`, `INSERT INTO` and `DELETE FROM`, qualified or not.
- A column **behind a table or its alias**: `o.total`, `orders.total`, `shop.orders.total`.
- The columns an `INSERT` **lists**, and those a `SET` assigns where the statement has one table.

A bare column — `SELECT totl` — is not: which of several tables, subqueries and output names it could
be is more than this reads.

## Silence wherever it is not certain

A name missed costs a hint; one accused wrongly costs the reader their trust in all the others. So a
name is left alone when it is a CTE, a subquery, a function or a temporary table, when an alias stands
for two things, when a clause was not understood, and **everywhere after a statement that changes what
there is to name** — a `CREATE`, a `USE`, a `SELECT … INTO`. SQL Server and Oracle keep synonyms, so a
table is never called missing there, while a column of one that is listed still is.

**Nothing is reported on an old reading.** What names are checked against is what
[completion](../editor.md#completion) holds, so before one is reported its namespace is read again if
that is more than ten seconds old, and once a minute while one stands. A script that ran a `CREATE` or
an `ALTER` has it read again at once. A namespace nobody has read, or that came back empty, proves
nothing. Inside an [open transaction](transaction.md) nothing is said: a table made there is on that
connection alone. And a name has to have **stood for most of a second**, being unknown until its last
letter.

One valid spelling is still marked: PostgreSQL's `t.f`, which calls the function `f(t)` as though it
were a column.

## Where it is

`sqlkit.Dialect.Names` reads what each name stands for, over `sqlkit.Lex` like everything else that
reads a script, and answers on the same `Review` the faults come back on. What differs between the
engines is a flag: `HomeSchema`, `Synonyms`, `SystemTables`, `HiddenColumns`, `ImplicitRecursion`, `WritesThroughQuery`. It knows no catalogue.
`features/editor/names.ts` looks the answer up in the one completion holds, and
`useNameWarnings.ts` is when. MongoDB and Redis name no tables this way and report nothing.

A change to `Names` is worth running over a corpus of statements a server accepts: PostgreSQL's own
regression scripts are what found `ROWS FROM (…)`.
