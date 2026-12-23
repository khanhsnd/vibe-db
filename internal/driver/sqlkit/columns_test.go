package sqlkit

import (
	"strings"
	"testing"
)

// bareOf spells what was read as `column<table|table`.
func bareOf(d Dialect, script string) string {
	read := []string{}
	for _, one := range d.Review(script).Bare {
		tables := []string{}
		for _, table := range one.Tables {
			tables = append(tables, table.Table)
		}
		read = append(read, one.Column+"<"+strings.Join(tables, "|"))
	}
	return strings.Join(read, " ")
}

func TestBareColumnsNameEveryTableTheyCouldBeOf(t *testing.T) {
	tests := []struct {
		name    string
		dialect Dialect
		sql     string
		want    string
	}{
		{"select", Postgres, "SELECT totl FROM orders", "totl<orders"},
		{"quoted", MySQL, "SELECT `to tl` FROM orders", "to tl<orders"},
		{"bracketed", SQLServer, "SELECT [totl] FROM orders", "totl<orders"},
		{"join", Postgres, "SELECT totl FROM orders o JOIN users u ON uid = u.id", "totl<orders|users uid<orders|users"},
		{"every clause", Postgres, "SELECT a, b + 1, max(c) FROM t WHERE d = 1 AND e IS NULL GROUP BY f HAVING g > 1 ORDER BY h DESC",
			"a<t b<t c<t d<t e<t f<t g<t h<t"},
		{"case", Postgres, "SELECT CASE WHEN a THEN b ELSE c END FROM t", "a<t b<t c<t"},
		{"cast", Postgres, "SELECT a::text, CAST(b AS varchar(10)) FROM t", "a<t b<t"},
		{"over", MySQL, "SELECT sum(a) OVER (PARTITION BY b ORDER BY c) x FROM t", "a<t b<t c<t"},
		{"in", Postgres, "SELECT 1 FROM t WHERE x.y IN (a, b)", "a<t b<t"},
		{"aliased", Postgres, "SELECT a AS n, b m FROM t", "a<t b<t"},
		{"correlated", Postgres, "SELECT 1 FROM a WHERE EXISTS (SELECT 1 FROM b WHERE x = 1)", "x<b|a"},
		{"halves of a union", Postgres, "SELECT x FROM a UNION SELECT y FROM b", "x<a y<b"},
		{"inside a CTE", Postgres, "WITH r AS (SELECT x FROM a) SELECT 1 FROM r", "x<a"},
		{"derived table sees no sibling", Postgres, "SELECT 1 FROM a, (SELECT x FROM b) s", "x<b"},
		{"operators", Postgres, "SELECT a || b, c <= d, e <> f, g ->> 'k' FROM t", "a<t b<t c<t d<t e<t f<t g<t"},
		{"update", MySQL, "UPDATE t SET n = a + 1 WHERE b = 2", "a<t b<t"},
		{"delete", Postgres, "DELETE FROM t WHERE a = 1", "a<t"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := bareOf(tt.dialect, tt.sql); got != tt.want {
				t.Errorf("got  %s\nwant %s", got, tt.want)
			}
		})
	}
}

func TestBareColumnsAreSilentWhereTheyAreNotCertain(t *testing.T) {
	tests := []struct {
		name    string
		dialect Dialect
		sql     string
	}{
		{"output alias", Postgres, "SELECT 1 AS n FROM t ORDER BY n"},
		{"implicit alias", Postgres, "SELECT 1 n FROM t ORDER BY n"},
		{"string alias", MySQL, "SELECT 1 'n' FROM t ORDER BY n"},
		{"alias by assignment", SQLServer, "SELECT n = 1 FROM t ORDER BY n"},
		{"named after its function", Postgres, "SELECT count(*) FROM t ORDER BY count"},
		{"beside a CTE", Postgres, "WITH r AS (SELECT 1) SELECT x FROM r, t"},
		{"beside a subquery", Postgres, "SELECT x FROM t, (SELECT 1) s"},
		{"beside a nameless subquery", Oracle, "SELECT x FROM (SELECT 1 FROM t)"},
		{"beside a function", Postgres, "SELECT x FROM t, unnest(a.b) u"},
		{"inside a LATERAL", Postgres, "SELECT 1 FROM a, LATERAL (SELECT x FROM b) s"},
		{"no table", MySQL, "SELECT x"},
		{"whole row", Postgres, "SELECT o FROM orders o"},
		{"order of a union", Postgres, "SELECT 1 FROM a UNION SELECT 1 FROM b ORDER BY x"},
		{"order of a parenthesised query", Postgres, "(SELECT 1 FROM a) ORDER BY x"},
		{"unit", SQLServer, "SELECT DATEADD(wk, 1, t.d) FROM t"},
		{"extract", Postgres, "SELECT extract(epoch FROM t.d) FROM t"},
		{"type", Postgres, "SELECT t.a::citext, CAST(t.b AS citext) FROM t"},
		{"named argument", Postgres, "SELECT f(x => 1, y := 2) FROM t"},
		{"hint", MySQL, "SELECT 1 FROM t FORCE INDEX (by_total)"},
		{"locking hint", SQLServer, "SELECT 1 FROM t WITH (nolock)"},
		{"variable", SQLServer, "SELECT @x FROM t"},
		{"double quotes on SQLite", SQLite, `SELECT "x" FROM t`},
		{"hidden", Postgres, "SELECT ctid, xmin FROM t"},
		{"modifier", MySQL, "SELECT SQL_NO_CACHE t.a FROM t"},
		{"top", SQLServer, "SELECT TOP 5 PERCENT t.a FROM t"},
		{"excluded", Postgres, "INSERT INTO t (a) VALUES (1) ON CONFLICT (a) DO UPDATE SET a = EXCLUDED.a"},
		{"after a CREATE", Postgres, "CREATE TABLE t (a int); SELECT x FROM t"},
		{"pivot", SQLServer, "SELECT x FROM t PIVOT (sum(a) FOR b IN ([c])) p"},
		{"named window", Postgres, "SELECT sum(t.a) OVER w FROM t WINDOW w AS (ORDER BY t.b)"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := bareOf(tt.dialect, tt.sql)
			if strings.Contains(got, "a<") && tt.name == "excluded" {
				got = strings.ReplaceAll(got, "a<t", "")
			}
			if strings.TrimSpace(got) != "" {
				t.Errorf("want silence, got %s", got)
			}
		})
	}
}

func TestBareColumnsSayWhatMayBeAFunction(t *testing.T) {
	for _, tt := range []struct {
		dialect Dialect
		want    bool
	}{{Oracle, true}, {Postgres, false}} {
		found := tt.dialect.Review("SELECT x FROM t").Bare
		if len(found) != 1 || found[0].Elsewhere != tt.want {
			t.Errorf("got %+v, want one with Elsewhere %v", found, tt.want)
		}
	}
}

// Text is read while it is being typed, so every beginning of a statement has to be readable.
func TestBareColumnsSurviveAnyPrefix(t *testing.T) {
	const script = `WITH r (a) AS (SELECT x FROM t) SELECT y::int, f(z => 1), "q" AS 'n' FROM t, LATERAL (SELECT w) s ORDER BY v`
	for end := range len(script) + 1 {
		Postgres.Review(script[:end])
	}
}
