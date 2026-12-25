package sqlkit

import (
	"database/sql"
	"testing"
)

func TestTypedTransactionIsReadPerEngine(t *testing.T) {
	tests := []struct {
		name      string
		dialect   Dialect
		statement string
		want      transactionVerb
		refused   bool
	}{
		{"begin", Postgres, "BEGIN", beginsTransaction, false},
		{"a comment first", MySQL, "-- move them\nbegin /* now */ work", beginsTransaction, false},
		{"start transaction", MySQL, "START TRANSACTION READ ONLY", beginsTransaction, false},
		{"an option nobody can carry out", MySQL, "START TRANSACTION WITH CONSISTENT SNAPSHOT", beginsTransaction, true},
		{"a MariaDB block", MySQL, "BEGIN NOT ATOMIC SELECT 1", notTransaction, false},
		{"sqlite's default", SQLite, "BEGIN DEFERRED TRANSACTION", beginsTransaction, false},
		{"sqlite's lock", SQLite, "BEGIN IMMEDIATE", beginsTransaction, true},
		{"a T-SQL transaction", SQLServer, "BEGIN TRAN", beginsTransaction, false},
		{"a T-SQL block", SQLServer, "BEGIN SELECT 1 END", notTransaction, false},
		{"a T-SQL block's end", SQLServer, "END", notTransaction, false},
		{"a PL/SQL block", Oracle, "BEGIN work", notTransaction, false},
		{"oracle commits", Oracle, "COMMIT", commitsTransaction, false},
		{"end", Postgres, "END", commitsTransaction, false},
		{"abort", Postgres, "ABORT", rollsBackTransaction, false},
		{"no chain", MySQL, "COMMIT AND NO CHAIN", commitsTransaction, false},
		{"a chain stays open", MySQL, "COMMIT AND CHAIN", notTransaction, false},
		{"a prepared transaction", Postgres, "COMMIT PREPARED 'x'", notTransaction, false},
		{"a savepoint", Postgres, "ROLLBACK TO SAVEPOINT a", notTransaction, false},
		{"a T-SQL savepoint", SQLServer, "ROLLBACK TRAN a", notTransaction, false},
		{"anything else", Postgres, "UPDATE t SET a = 'BEGIN'", notTransaction, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			verb, _, err := tt.dialect.transaction(tt.statement)
			if verb != tt.want || (err != nil) != tt.refused {
				t.Errorf("transaction(%q) = %v, %v; want %v, refused %v",
					tt.statement, verb, err, tt.want, tt.refused)
			}
		})
	}
}

func TestTypedTransactionKeepsItsOptions(t *testing.T) {
	_, options, err := Postgres.transaction("BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY")
	if err != nil {
		t.Fatal(err)
	}
	if options.Isolation != sql.LevelRepeatableRead || !options.ReadOnly {
		t.Errorf("want repeatable read and read only, got %+v", options)
	}
}
