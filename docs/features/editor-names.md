# Following and renaming a name in the editor

[← Features and UI behaviour](../features.md)

What each name of a SQL script stands for is already read, to
[mark the ones that do not exist](unknown-names.md). The same reading answers two more questions.

## Following a name

`Ctrl`+click a name (`Cmd` on a Mac), or `F12` with the caret in it. Holding `Ctrl` over one underlines
it first, and a name that is not underlined leads nowhere.

| On | Goes to |
|---|---|
| A table, or a column behind one | The table's designer. It opens on the table, not on the field |
| A column on its own | The table that holds it, where only one the query reads does |
| A view | Its definition, where the engine keeps one |
| An alias, or a `WITH` name | Where the statement declares it |
| The `orders` of `orders.total` | The table |

A table leads somewhere only once [completion](../editor.md#completion) holds its namespace. **Links are
dropped the moment the text changes** and come back with the next review: a mark a letter out is untidy,
but a press that opened the wrong table is wrong.

## Renaming an alias

`F2` with the caret in an alias or a `WITH` name renames it everywhere its statement uses it, as one
step of the undo. It edits the text and reaches no server. A new name that needs quoting is quoted in
the engine's own way.

**It counts rather than trusts.** A rename that missed one use breaks the statement, or quietly changes
what it reads. So every token spelled the same has to be accounted for, as this name or as another, and
one that is not refuses the whole rename and says which line it is on. `row_to_json(o)` is such a one:
a bare `o` may be the alias's whole row or a column. It also refuses:

- a **table's own name**, which only an alias can change;
- a name **already used** in the statement, which could be taken for that one.

What a name shadows is respected: an `x` of a subquery is not the `x` around it, the halves of a `UNION`
share nothing, and in `WITH orders AS (SELECT … FROM orders)` the inner `orders` is the table, except on
the engines where a `WITH` may read itself unasked (`ImplicitRecursion`).

An alias is still read after a `CREATE TEMP TABLE`, where the catalogue can no longer be asked: it is the
statement's own, whatever it stands for. Inside a `CREATE VIEW` or a routine's body nothing is read.

## Where it is

`Review.Locals` carries each such name, its uses, and why it cannot be renamed; `Text.RenameLocal`
answers with the edits, or with a refusal, which is a sentence and not an error. Both are
`sqlkit/locals.go`, over what `sqlkit/names.go` reads. MongoDB and Redis declare no names. In the editor,
`links.ts` is the following and `RenameLocalDialog.tsx` the renaming.

A change to either is worth running over statements a server accepts: rename every name in PostgreSQL's
regression scripts, run each before and after, and compare the rows.
