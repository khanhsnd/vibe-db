package sqlkit

import "testing"

// TestReviewVouchesOnlyForReads is every way past a read-only connection that was found when the
// rule still read a statement's first word against a list of writes: each is a script the engine
// runs as a write, and each must now come back as not a read.
func TestReviewVouchesOnlyForReads(t *testing.T) {
	cases := []struct {
		name    string
		dialect Dialect
		script  string
	}{
		{"mysql executable comment", MySQL, "/*!DELETE FROM t*/ WHERE 1=1"},
		{"mysql versioned comment", MySQL, "/*!50000 DROP TABLE users */"},
		{"mysql into outfile", MySQL, "SELECT * FROM t /*!INTO OUTFILE '/tmp/x' */"},
		{"mysql set global", MySQL, "SET GLOBAL read_only = 0"},
		{"mysql load data", MySQL, "LOAD DATA INFILE '/x' INTO TABLE t"},
		{"postgres copy program", Postgres, "COPY t FROM PROGRAM 'rm -rf /'"},
		{"postgres explain analyze", Postgres, "EXPLAIN ANALYZE DELETE FROM t"},
		{"postgres select into", Postgres, "SELECT * INTO t2 FROM t"},
		{"postgres cte delete", Postgres, "WITH d AS (DELETE FROM t RETURNING *) SELECT * FROM d"},
		{"sqlserver batch", SQLServer, "SELECT 1 DELETE FROM t"},
		{"sqlserver exec", SQLServer, "EXEC xp_cmdshell 'dir'"},
		{"oracle block", Oracle, "BEGIN DELETE FROM t; END;"},
		{"sqlite pragma", SQLite, "PRAGMA writable_schema = 1"},
	}

	for _, c := range cases {
		for _, one := range c.dialect.Review(c.script).Statements {
			if one.Reads {
				t.Errorf("%s: %q vouched for as a read", c.name, one.SQL)
			}
		}
	}
}

// TestReviewStillReadsAReadAsOne is the other half: the guard is no use if it refuses SELECT.
func TestReviewStillReadsAReadAsOne(t *testing.T) {
	cases := []struct {
		dialect Dialect
		script  string
	}{
		{MySQL, "SELECT * FROM t WHERE a = 'delete'"},
		{MySQL, "SHOW TABLES"},
		{MySQL, "SELECT REPLACE(name, 'a', 'b') FROM t -- drop"},
		{Postgres, "WITH x AS (SELECT 1) SELECT * FROM x"},
		{Postgres, "SELECT * FROM t FOR UPDATE"},
		{Postgres, "EXPLAIN SELECT 1"},
		{SQLServer, "SELECT TOP 10 * FROM [delete]"},
		{Oracle, "SELECT q'[it's a delete]' FROM dual"},
	}

	for _, c := range cases {
		for _, one := range c.dialect.Review(c.script).Statements {
			if !one.Reads {
				t.Errorf("%q not vouched for as a read", one.SQL)
			}
		}
	}
}

// TestLexReadsTheQuotesThatHideAStatement is the two literals that, read wrongly, swallow the rest
// of a script into one string — and with it a DELETE that the server then runs.
func TestLexReadsTheQuotesThatHideAStatement(t *testing.T) {
	cases := []struct {
		dialect Dialect
		script  string
		want    int
	}{
		{Postgres, `SET application_name = E'\''; DELETE FROM t; SELECT E'\''`, 3},
		{Oracle, `SELECT q'[it's]' FROM dual; DELETE FROM t`, 2},
		{Oracle, `SELECT Q'{a ; b}' FROM dual`, 1},
	}

	for _, c := range cases {
		if got := len(c.dialect.Spans(c.script)); got != c.want {
			t.Errorf("Spans(%q) = %d statements, want %d", c.script, got, c.want)
		}
		for _, problem := range c.dialect.Review(c.script).Problems {
			t.Errorf("Review(%q) reported %q", c.script, problem.Message)
		}
	}
}

// TestHasClauseReadsStringsAsTheEngineDoes is the WHERE that is not there: a string that holds one
// was read as a clause by a scanner of its own, and an UPDATE of every row went unconfirmed.
func TestHasClauseReadsStringsAsTheEngineDoes(t *testing.T) {
	cases := []struct {
		dialect Dialect
		script  string
	}{
		{Postgres, "UPDATE t SET note = $$ where $$"},
		{Postgres, `UPDATE t SET path = 'C:\', note = ' where '`},
		{SQLite, `UPDATE t SET path = 'C:\', note = ' where '`},
	}
	for _, c := range cases {
		if c.dialect.HasClause(c.script, "where") {
			t.Errorf("HasClause(%q) found a WHERE inside a string", c.script)
		}
	}
}

// TestExplainableRefusesWhatWouldBecomeAnotherExplain is Explain pressed on `ANALYZE DELETE FROM t`:
// written after `EXPLAIN `, it is `EXPLAIN ANALYZE DELETE`, which runs the DELETE.
func TestExplainableRefusesWhatWouldBecomeAnotherExplain(t *testing.T) {
	for _, statement := range []string{"ANALYZE DELETE FROM t", "analyse verbose delete from t", "EXPLAIN ANALYZE SELECT 1", "VERBOSE DELETE FROM t"} {
		if Explainable(statement) {
			t.Errorf("Explainable(%q) = true", statement)
		}
	}
	for _, statement := range []string{"SELECT 1", "  -- why\nDELETE FROM t WHERE id = 1", "(SELECT 1)", "WITH x AS (SELECT 1) SELECT * FROM x"} {
		if !Explainable(statement) {
			t.Errorf("Explainable(%q) = false", statement)
		}
	}
}
