package app

import "testing"

// runShop runs a script on a read-write connection to the two-row table agentApp seeds.
func runShop(t *testing.T, script string) ScriptResult {
	t.Helper()
	app := agentApp(t)
	t.Cleanup(app.sessions.CloseAll)

	opened, err := app.Connections.Connect("a", "")
	if err != nil {
		t.Fatal(err)
	}
	result, err := app.Queries.Run(opened.ID, QueryInput{SQL: script, MaxRows: 100})
	if err != nil {
		t.Fatal(err)
	}
	return result
}

// A script says how many rows it changed as a whole: reporting nought for one that wrote hundreds
// reads as a write that matched nothing.
func TestAScriptAddsUpTheRowsItsStatementsChanged(t *testing.T) {
	tests := map[string]struct {
		script string
		want   int64
	}{
		"writes between a BEGIN and a COMMIT": {`BEGIN;
			UPDATE users SET name = 'x' WHERE id = 1;
			UPDATE users SET name = 'y';
			COMMIT;`, 3},
		"writes before a SELECT":  {`UPDATE users SET name = 'x'; SELECT * FROM users;`, 2},
		"writes before a refusal": {`UPDATE users SET name = 'x'; UPDATE nope SET a = 1;`, 2},
		"one statement":           {`UPDATE users SET name = 'x'`, 2},
		"no write at all":         {`BEGIN; COMMIT;`, 0},
	}

	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			if got := runShop(t, tt.script).RowsAffected; got != tt.want {
				t.Errorf("want %d rows affected, got %d", tt.want, got)
			}
		})
	}
}

// A typed BEGIN has to be the transaction every statement after it runs in: sent to a pooled
// connection of its own, the ROLLBACK at the end would undo nothing.
func TestATypedRollbackUndoesTheScript(t *testing.T) {
	got := runShop(t, `BEGIN;
		DELETE FROM users;
		ROLLBACK;
		SELECT count(*) FROM users;`)

	if count := *got.Rows[0][0]; count != "2" {
		t.Errorf("want both rows back, got %s", count)
	}
}

// A script that stops inside a transaction leaves it open, for the reader to end with the button.
func TestAScriptThatStopsLeavesItsTransactionOpen(t *testing.T) {
	app := agentApp(t)
	t.Cleanup(app.sessions.CloseAll)
	opened, err := app.Connections.Connect("a", "")
	if err != nil {
		t.Fatal(err)
	}

	script := QueryInput{SQL: `BEGIN; DELETE FROM users; UPDATE nope SET a = 1; COMMIT;`, MaxRows: 10}
	if _, err := app.Queries.Run(opened.ID, script); err != nil {
		t.Fatal(err)
	}
	if !app.Connections.InTransaction(opened.ID) {
		t.Fatal("want the transaction still open")
	}
	if _, err := app.Connections.RollbackTransaction(opened.ID); err != nil {
		t.Fatal(err)
	}

	left, err := app.Queries.Run(opened.ID, QueryInput{SQL: `SELECT * FROM users`, MaxRows: 10})
	if err != nil || len(left.Rows) != 2 {
		t.Errorf("want both rows back, got %d (%v)", len(left.Rows), err)
	}
}
