package sqlkit

import (
	"strings"
	"testing"
)

// renamed marks the name to rename with `|` and answers the script with the edits put in, or the
// refusal behind a `!`.
func renamed(d Dialect, marked, name string) string {
	offset := strings.Index(marked, "|")
	script := strings.Replace(marked, "|", "", 1)
	answer := d.RenameLocal(script, offset, name)
	if answer.Refusal != "" {
		return "!" + answer.Refusal
	}
	for at := len(answer.Edits) - 1; at >= 0; at-- {
		one := answer.Edits[at]
		script = script[:one.Start] + one.Text + script[one.End:]
	}
	return script
}

func TestRenameLocal(t *testing.T) {
	tests := []struct {
		name    string
		dialect Dialect
		script  string
		to      string
		want    string
	}{
		{"alias from its declaration", Postgres, "SELECT o.id, o.* FROM orders |o WHERE o.id = 1", "ord", "SELECT ord.id, ord.* FROM orders ord WHERE ord.id = 1"},
		{"alias from a use", MySQL, "SELECT |o.id FROM orders AS o", "ord", "SELECT ord.id FROM orders AS ord"},
		{"a column of the same name stays", Postgres, "SELECT x.o, o.o FROM a |o, b x", "p", "SELECT x.o, p.o FROM a p, b x"},
		{"strings and comments stay", Postgres, "SELECT o.id, 'o.id' -- o.id\nFROM a |o", "p", "SELECT p.id, 'o.id' -- o.id\nFROM a p"},
		{"parameters stay", Oracle, "SELECT o.id FROM a |o WHERE o.x = :o", "p", "SELECT p.id FROM a p WHERE p.x = :o"},
		{"string prefix stays", SQLServer, "SELECT n.id FROM a |n WHERE n.x = N'v'", "p", "SELECT p.id FROM a p WHERE p.x = N'v'"},
		{"shadowed", Postgres, "SELECT x.i FROM a |x WHERE x.i IN (SELECT x.j FROM b x)", "y", "SELECT y.i FROM a y WHERE y.i IN (SELECT x.j FROM b x)"},
		{"shadowing", Postgres, "SELECT x.i FROM a x WHERE x.i IN (SELECT x.j FROM b |x)", "y", "SELECT x.i FROM a x WHERE x.i IN (SELECT y.j FROM b y)"},
		{"correlated", Postgres, "SELECT 1 FROM a |x WHERE EXISTS (SELECT 1 FROM b y WHERE y.i = x.j)", "z", "SELECT 1 FROM a z WHERE EXISTS (SELECT 1 FROM b y WHERE y.i = z.j)"},
		{"one half of a union", Postgres, "SELECT x.i FROM a |x UNION SELECT x.i FROM b x", "y", "SELECT y.i FROM a y UNION SELECT x.i FROM b x"},
		{"derived table", MySQL, "SELECT |d.n FROM (SELECT 1 AS n) d", "e", "SELECT e.n FROM (SELECT 1 AS n) e"},
		{"cte", Postgres, "WITH |r AS (SELECT 1 AS n) SELECT r.n FROM r JOIN r q ON q.n = r.n", "s", "WITH s AS (SELECT 1 AS n) SELECT s.n FROM s JOIN s q ON q.n = s.n"},
		{"recursive cte", Postgres, "WITH RECURSIVE r (n) AS (SELECT 1 UNION ALL SELECT r.n + 1 FROM |r) SELECT * FROM r", "s", "WITH RECURSIVE s (n) AS (SELECT 1 UNION ALL SELECT s.n + 1 FROM s) SELECT * FROM s"},
		{"recursive without the word", SQLServer, "WITH r AS (SELECT 1 AS n UNION ALL SELECT r.n + 1 FROM r) SELECT * FROM |r", "s", "WITH s AS (SELECT 1 AS n UNION ALL SELECT s.n + 1 FROM s) SELECT * FROM s"},
		{"cte over its own table", Postgres, "WITH |orders AS (SELECT orders.id FROM orders) SELECT orders.id FROM orders", "recent", "WITH recent AS (SELECT orders.id FROM orders) SELECT recent.id FROM recent"},
		{"cte of a subquery", Postgres, "SELECT 1 FROM (WITH |r AS (SELECT 1) SELECT * FROM r) x, r", "s", "SELECT 1 FROM (WITH s AS (SELECT 1) SELECT * FROM s) x, r"},
		{"insert into the table behind the name", Postgres, "WITH |t AS (SELECT 1) INSERT INTO t SELECT * FROM t", "p", "WITH p AS (SELECT 1) INSERT INTO t SELECT * FROM p"},
		{"insert through the query", SQLServer, "WITH |t AS (SELECT a FROM b) INSERT INTO t (a) VALUES (1)", "p", "WITH p AS (SELECT a FROM b) INSERT INTO p (a) VALUES (1)"},
		{"update by alias", SQLServer, "UPDATE o SET n = 1 FROM orders |o WHERE o.id = 1", "p", "UPDATE p SET n = 1 FROM orders p WHERE p.id = 1"},
		{"delete by alias", MySQL, "DELETE o, u FROM orders |o JOIN users u ON u.id = o.uid", "p", "DELETE p, u FROM orders p JOIN users u ON u.id = p.uid"},
		{"for update of", Postgres, "SELECT o.id FROM orders |o FOR UPDATE OF o", "p", "SELECT p.id FROM orders p FOR UPDATE OF p"},
		{"window", Postgres, "SELECT sum(o.a) OVER w FROM orders o WINDOW |w AS (ORDER BY o.b)", "v", "SELECT sum(o.a) OVER v FROM orders o WINDOW v AS (ORDER BY o.b)"},
		{"after a temporary table", Postgres, "CREATE TEMP TABLE t AS SELECT 1; SELECT x.n FROM t |x", "y", "CREATE TEMP TABLE t AS SELECT 1; SELECT y.n FROM t y"},
		{"another statement", Postgres, "SELECT o.a FROM x o; SELECT o.b FROM y |o", "p", "SELECT o.a FROM x o; SELECT p.b FROM y p"},
		{"after other letters", Postgres, "-- đơn hàng\nSELECT o.\"tổng\" FROM orders |o", "p", "-- đơn hàng\nSELECT p.\"tổng\" FROM orders p"},

		{"quoted where it must be", MySQL, "SELECT o.id FROM a |o", "đơn hàng", "SELECT `đơn hàng`.id FROM a `đơn hàng`"},
		{"keyword", Postgres, "SELECT o.id FROM a |o", "user", `SELECT "user".id FROM a "user"`},
		{"quoted as typed", SQLServer, "SELECT o.id FROM a |o", "[p]", "SELECT [p].id FROM a [p]"},
		{"quote inside", MySQL, "SELECT o.id FROM a |o", "a`b", "SELECT `a``b`.id FROM a `a``b`"},

		{"whole row", Postgres, "SELECT o.id,\nrow_to_json(o) FROM orders |o", "p", "!“o” is also on line 2, where what it stands for cannot be told for certain."},
		{"column of the same name", Postgres, "SELECT o FROM orders |o", "p", "!“o” is also on line 1, where what it stands for cannot be told for certain."},
		{"function's column", Postgres, "SELECT g.g FROM generate_series(1, 3) |g", "p", "!“g” is also on line 1, where what it stands for cannot be told for certain."},
		{"function with typed columns", Postgres, "SELECT * FROM ROWS FROM (|f(1) AS (id int))", "p", "!There is no alias or WITH name here to rename."},
		{"declared twice", Postgres, "SELECT x.i FROM a |x, b x", "p", "!“x” is also on line 1, where what it stands for cannot be told for certain."},
		{"quoted as a string", SQLServer, `SELECT "o".id FROM orders |o`, "p", "!“o” is also on line 1, where what it stands for cannot be told for certain."},
		{"taken", Postgres, "SELECT o.id FROM orders |o JOIN users u ON u.id = o.uid", "U", "!“U” is already used in this statement, on line 1."},
		{"taken by a column", Postgres, "SELECT total FROM orders |o", "total", "!“total” is already used in this statement, on line 1."},
		{"table", Postgres, "SELECT |orders.id FROM orders", "p", "!“orders” is the table's own name here. Only an alias or a WITH name can be renamed."},
		{"nothing there", Postgres, "SELECT o.i|d FROM orders o", "p", "!There is no alias or WITH name here to rename."},
		{"empty", Postgres, "SELECT o.id FROM orders |o", "  ", "!A name cannot be empty."},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := renamed(tt.dialect, tt.script, tt.to); got != tt.want {
				t.Errorf("rename to %q in %s\n got %s\nwant %s", tt.to, tt.script, got, tt.want)
			}
		})
	}
}

// A script is read on every pause in the typing, so every cut of one has to be survived.
func TestLocalsSurvivesAnyPrefix(t *testing.T) {
	const script = "WITH r (n) AS (SELECT 1) DELETE o, FROM a x USING b o WHERE x.i = (SELECT o.* FROM f(1) g " +
		"UNION SELECT 1 FROM r FOR UPDATE OF r) WINDOW w AS (ORDER BY 1); UPDATE o SET a = 1 FROM t o"
	for _, dialect := range []Dialect{MySQL, Postgres, SQLite, SQLServer, Oracle} {
		for end := range len(script) {
			dialect.Locals(script[:end])
			dialect.Locals(script[end:])
		}
	}
}
