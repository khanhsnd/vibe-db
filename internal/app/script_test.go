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
