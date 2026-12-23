package sqlkit

import (
	"slices"
	"strings"
	"testing"
)

// namesOf spells what was read as `table` or `table.column`, qualified where the script was.
func namesOf(d Dialect, script string) []string {
	read := []string{}
	for _, one := range d.Names(script) {
		text := one.Table
		if one.Namespace != "" {
			text = one.Namespace + "/" + text
		}
		if one.Column != "" {
			text += "." + one.Column
		}
		read = append(read, text)
	}
	return read
}

func TestNamesReadsWhatEachStandsFor(t *testing.T) {
	tests := []struct {
		name    string
		dialect Dialect
		sql     string
		want    string
	}{
		{"alias", Postgres, "SELECT o.total FROM orders o", "orders.total orders"},
		{"alias with AS", MySQL, "SELECT o.total FROM orders AS o", "orders.total orders"},
		{"the table's own name", MySQL, "SELECT orders.total FROM orders", "orders.total orders"},
		{"quoted", MySQL, "SELECT `o`.`to tal` FROM `orders` `o`", "orders.to tal orders"},
		{"bracketed", SQLServer, "SELECT o.[to]]tal] FROM [orders] o", "dbo/orders.to]tal dbo/orders"},
		{"qualified", Postgres, "SELECT s.sku FROM stock.items s", "stock/items.sku stock/items"},
		{"qualified column", Postgres, "SELECT stock.items.sku FROM stock.items", "stock/items.sku stock/items"},
		{"join", Postgres, "SELECT 1 FROM a x LEFT JOIN b y ON x.i = y.j", "a b a.i b.j"},
		{"comma", Postgres, "SELECT 1 FROM a x, b y WHERE x.i = y.j", "a b a.i b.j"},
		{"group", Postgres, "SELECT x.i, y.j FROM (a x JOIN b y ON x.k = y.k)", "a.i b.j a b a.k b.k"},
		{"correlated", Postgres, "SELECT 1 FROM a x WHERE EXISTS (SELECT 1 FROM b y WHERE y.i = x.j)", "a b b.i a.j"},
		{"inner shadows outer", Postgres, "SELECT x.i FROM a x WHERE 1 IN (SELECT x.j FROM b x)", "a.i a b.j b"},
		{"cte", Postgres, "WITH r AS (SELECT o.id FROM orders o) SELECT r.any FROM r JOIN users u ON u.id = r.id", "orders.id orders users users.id"},
		{"insert", Postgres, "INSERT INTO orders (id, total) VALUES (1, 2)", "orders orders.id orders.total"},
		{"insert select", MySQL, "INSERT IGNORE INTO orders (id) SELECT o.x FROM old o", "orders orders.id old.x old"},
		{"upsert", Postgres, "INSERT INTO orders AS t (id) VALUES (1) ON CONFLICT (id) DO UPDATE SET n = t.n + EXCLUDED.n, m = 1", "orders orders.id orders.n"},
		{"update", MySQL, "UPDATE orders SET total = 1, note = 'a, b = c' WHERE orders.id = 1", "orders orders.total orders.note orders.id"},
		{"update by alias", SQLServer, "UPDATE o SET total = 1 FROM orders o", "dbo/orders.total dbo/orders"},
		{"update from", Postgres, "UPDATE orders SET total = u.t FROM users u", "orders orders.total users.t users"},
		{"delete", Postgres, "DELETE FROM orders o USING users u WHERE o.uid = u.id", "orders users orders.uid users.id"},
		{"delete by alias", MySQL, "DELETE o FROM orders o WHERE o.id = 1", "orders orders.id"},
		{"union", Postgres, "SELECT x.i FROM a x UNION SELECT y.j FROM b y ORDER BY 1, 2", "a.i a b.j b"},
		{"after another statement", Postgres, "SELECT 1; SELECT o.id FROM orders o", "orders.id orders"},
		{"for update", Postgres, "SELECT o.id FROM orders o WHERE o.id = 1 FOR UPDATE OF o", "orders.id orders orders.id"},
		{"apply", SQLServer, "SELECT x.i FROM a x CROSS APPLY (SELECT TOP 1 y.j FROM b y WHERE y.k = x.k) z", "dbo/a.i dbo/a dbo/b.j dbo/b dbo/b.k dbo/a.k"},
		{"hint", SQLServer, "SELECT o.id FROM orders o WITH (NOLOCK) JOIN users u ON u.id = o.uid", "dbo/orders.id dbo/orders dbo/users dbo/users.id dbo/orders.uid"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			want := strings.Fields(strings.ReplaceAll(tt.want, "to tal", "to_tal"))
			got := namesOf(tt.dialect, tt.sql)
			for at := range got {
				got[at] = strings.ReplaceAll(got[at], " ", "_")
			}
			if !slices.Equal(got, want) {
				t.Errorf("Names(%s)\n got %v\nwant %v", tt.sql, got, want)
			}
		})
	}
}

// Every statement here is a valid one naming something no catalogue lists under that name, or is
// more than this reads. What must not come back is any name but the ones in want: each other one
// would be a warning under a statement that runs.
func TestNamesIsSilentWhereItIsNotCertain(t *testing.T) {
	tests := []struct {
		name    string
		dialect Dialect
		sql     string
		want    string
	}{
		{"temporary table", Postgres, "CREATE TEMP TABLE t AS SELECT 1; SELECT t.x FROM t", ""},
		{"select into", SQLServer, "SELECT * INTO copy FROM a; SELECT c.x FROM copy c", ""},
		{"another database", MySQL, "USE other; SELECT o.x FROM orders o", ""},
		{"another search path", Postgres, "SET search_path TO x; SELECT o.x FROM orders o", ""},
		{"create with no semicolon", SQLServer, "SELECT 1 CREATE TABLE t (i int) SELECT t.x FROM t", ""},
		{"temp name", SQLServer, "SELECT t.x FROM #tmp t", ""},
		{"table variable", SQLServer, "SELECT t.x FROM @rows t", ""},
		{"database link", Oracle, "SELECT t.x FROM orders@remote t", ""},
		{"three parts", SQLServer, "SELECT t.x FROM db.dbo.orders t", ""},
		{"two dots", SQLServer, "SELECT t.x FROM db..orders t", ""},
		{"extract", Postgres, "SELECT EXTRACT(year FROM o.at), TRIM(both ' ' FROM o.n), SUBSTRING(o.n FROM 2) FROM orders o", "orders.at orders.n orders.n orders"},
		{"is distinct from", Postgres, "SELECT 1 FROM orders o WHERE o.a IS DISTINCT FROM b AND o.c IS NOT DISTINCT FROM d", "orders orders.a orders.c"},
		{"function", Postgres, "SELECT g.n FROM generate_series(1, 3) g", ""},
		{"function by its own name", Postgres, "SELECT unnest.x FROM unnest(ARRAY[1]) JOIN LATERAL f(1) ON true", ""},
		{"function with columns", Postgres, "SELECT j.a FROM json_to_recordset('[]') AS j(a int, b text)", ""},
		{"renamed columns", Postgres, "SELECT o.a FROM orders AS o (a, b)", ""},
		{"rows from", Postgres, "SELECT z.a FROM ROWS FROM (f(1), g(2)) AS z (a, b)", ""},
		{"derived", MySQL, "SELECT d.any FROM (SELECT 1 AS any) d", ""},
		{"derived union", Postgres, "SELECT d.any FROM ((SELECT 1) UNION (SELECT 2)) d", ""},
		{"values", Postgres, "SELECT v.a FROM (VALUES (1, 2)) AS v (a, b)", ""},
		{"alias bound twice", Postgres, "SELECT x.i FROM a x UNION SELECT x.i FROM (SELECT 1 AS i) x", "a.i a"},
		{"cte with columns", Postgres, "WITH RECURSIVE r (n) AS (SELECT 1 UNION ALL SELECT r.n + 1 FROM r) SELECT r.n FROM r", ""},
		{"cte materialized", Postgres, "WITH r AS NOT MATERIALIZED (SELECT 1 AS n) SELECT r.n FROM r", ""},
		{"cte over its own table", Postgres, "WITH orders AS (SELECT o.x FROM orders o) SELECT z.y FROM orders z", "orders.x orders"},
		{"recursive cte over itself", Postgres, "WITH RECURSIVE orders AS (SELECT o.x FROM orders o) SELECT 1", ""},
		{"cte named like a table", Postgres, "WITH orders AS (SELECT 1 AS n) SELECT o.n FROM orders o", ""},
		{"writing cte", Postgres, "WITH d AS (DELETE FROM a RETURNING a.id) INSERT INTO b (id) SELECT d.id FROM d", "a a.id b b.id"},
		{"hidden columns", Postgres, "SELECT o.ctid, o.xmin FROM orders o", "orders"},
		{"rowid", SQLite, "SELECT o.rowid FROM orders o", "orders"},
		{"sequence", Oracle, "SELECT ids.nextval FROM dual", "dual"},
		{"method", SQLServer, "SELECT o.doc.value('x', 'int'), o.at.ToString() FROM orders o", "dbo/orders"},
		{"function in a schema", Postgres, "SELECT billing.tax(o.total) FROM orders o", "orders.total orders"},
		{"outer join mark", Oracle, "SELECT 1 FROM a x, b y WHERE x.i = y.i(+)", "a b a.i"},
		{"excluded", SQLite, "INSERT INTO t (a) VALUES (1) ON CONFLICT DO UPDATE SET a = excluded.a, b = excluded.b", "t t.a"},
		{"output", SQLServer, "DELETE FROM t OUTPUT deleted.x WHERE t.id = 1", "dbo/t dbo/t.id"},
		{"duplicate key", MySQL, "INSERT INTO t (a) SELECT s.a FROM s ON DUPLICATE KEY UPDATE a = 1, b = 2", "t t.a s.a s"},
		{"string alias", MySQL, "SELECT 'a.b' AS 'x.y', o.id FROM orders o", "orders.id orders"},
		{"star", Postgres, "SELECT o.*, count(*) FROM orders o", "orders"},
		{"placeholders", MySQL, "SELECT o.id FROM ? o WHERE o.id = :id", ""},
		{"template", MySQL, "SELECT o.id FROM {{orders}} o", ""},
		{"variable name", MySQL, "SELECT o.id FROM $orders o", ""},
		{"executable comment", MySQL, "SELECT /*! STRAIGHT_JOIN */ o.id FROM orders o", ""},
		{"index hint", MySQL, "SELECT o.id FROM orders o FORCE INDEX (a, b) LIMIT 1, 2", "orders.id orders"},
		{"unclosed", Postgres, "SELECT o.id FROM orders o WHERE o.n = 'x", ""},
		{"half written", Postgres, "SELECT o. FROM orders o", ""},
		{"nothing after from", Postgres, "SELECT o.id FROM", ""},
		{"nothing after join", Postgres, "SELECT o.id FROM orders o JOIN", "orders"},
		{"update statistics", SQLServer, "UPDATE STATISTICS orders", ""},
		{"update many", MySQL, "UPDATE a x JOIN b y ON x.i = y.i SET n = 1, m = 2", "a b a.i b.i"},
		{"update top", SQLServer, "UPDATE TOP (5) orders SET x = 1", ""},
		{"window", Postgres, "SELECT sum(o.a) OVER w FROM orders o WINDOW w AS (PARTITION BY o.b), v AS (ORDER BY o.c)", "orders.a orders orders.b orders.c"},
		{"insert expression list", Postgres, "INSERT INTO t (SELECT a FROM b)", "t b"},
		{"merge", SQLServer, "MERGE INTO t USING s ON t.i = s.i WHEN MATCHED THEN UPDATE SET x = 1;", ""},
		{"block", Oracle, "DECLARE r orders%ROWTYPE; BEGIN SELECT r.x FROM orders r; END;", ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := namesOf(tt.dialect, tt.sql); !slices.Equal(got, strings.Fields(tt.want)) {
				t.Errorf("Names(%s)\n got %v\nwant %v", tt.sql, got, strings.Fields(tt.want))
			}
		})
	}
}

func TestNamesPointAtTheNameAlone(t *testing.T) {
	const script = "SELECT 1;\n-- ghi chú\nSELECT o.\"tổng\" FROM shop.orders o"
	for _, one := range Postgres.Names(script) {
		want := `"tổng"`
		if one.Column == "" {
			want = "orders"
		}
		if got := script[one.Start:one.End]; got != want {
			t.Errorf("name at %d..%d is %q, want %q", one.Start, one.End, got, want)
		}
	}
}

// A script is read on every pause in the typing, so every cut of one has to be survived.
func TestNamesSurvivesAnyPrefix(t *testing.T) {
	const script = "WITH r (n) AS (SELECT 1) UPDATE a x SET b = (SELECT y.c FROM (d y JOIN e ON 1=1)), f = 2 " +
		"FROM g, LATERAL (SELECT 1) h WHERE x.i = 1; INSERT INTO t (a, b) VALUES (1, 2); DELETE FROM q USING z"
	for _, dialect := range []Dialect{MySQL, Postgres, SQLite, SQLServer, Oracle} {
		for end := range len(script) {
			dialect.Names(script[:end])
			dialect.Names(script[end:])
		}
	}
}

func TestNamesSaysWhatMayBeElsewhere(t *testing.T) {
	tests := []struct {
		dialect Dialect
		sql     string
		want    bool
	}{
		{Postgres, "SELECT 1 FROM orders", false},
		{Postgres, "SELECT 1 FROM pg_class", true},
		{SQLite, "SELECT 1 FROM sqlite_master", true},
		{Oracle, "SELECT 1 FROM user_tables", true},
		{SQLServer, "SELECT 1 FROM orders", true},
	}
	for _, tt := range tests {
		if got := tt.dialect.Names(tt.sql); len(got) != 1 || got[0].Elsewhere != tt.want {
			t.Errorf("Names(%s) = %+v, want Elsewhere %v", tt.sql, got, tt.want)
		}
	}
}
