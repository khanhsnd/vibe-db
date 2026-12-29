package app

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/history"
	historyfile "github.com/khanhsnd/vibe-db/internal/history/jsonfile"
	"github.com/khanhsnd/vibe-db/internal/longvalue"
	profilefile "github.com/khanhsnd/vibe-db/internal/profile/jsonfile"
	"github.com/khanhsnd/vibe-db/internal/session"
)

const longRows = 200

// longDocument is the value every row of the test's table holds: a 100 KB array of small objects.
var longDocument = "[" + strings.Repeat(`{"name":"Nguyễn","ok":true},`, 3500) + "0]"

// longValueApp is an app open on a SQLite table of long JSON documents, which is the shape that took
// the window down: a thousand rows of it crossed the bridge whole.
func longValueApp(t *testing.T) (*App, string) {
	t.Helper()
	dir := t.TempDir()

	// An empty file is an empty SQLite database, and a path that is not there is refused.
	if err := os.WriteFile(filepath.Join(dir, "docs.db"), nil, 0o600); err != nil {
		t.Fatal(err)
	}

	profiles := profilefile.New(filepath.Join(dir, "connections.json"))
	saved := domain.ConnectionProfile{
		ID: "p", Name: "Docs", Engine: domain.EngineSQLite, Database: filepath.Join(dir, "docs.db"),
		Auth: domain.AuthPassword, TLS: domain.TLSOptions{Mode: domain.TLSPreferred},
	}
	if err := profiles.Save(saved); err != nil {
		t.Fatal(err)
	}

	sessions, values := session.NewManager(engines()), longvalue.NewStore()
	t.Cleanup(sessions.CloseAll)
	app := &App{
		Connections: NewConnectionAPI(profiles, nil, sessions, nil, nil, nil, values),
		Queries: NewQueryAPI(sessions, historyfile.New(filepath.Join(dir, "history.json")), nil,
			history.NewLog(), values),
		sessions: sessions,
	}

	opened, err := sessions.Open(t.Context(), saved, session.Secrets{})
	if err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{
		`CREATE TABLE docs (id INTEGER PRIMARY KEY, body TEXT)`,
		`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200)
		 INSERT INTO docs SELECT i, '` + longDocument + `' FROM n`,
	} {
		if _, err := app.Queries.Run(opened.ID, QueryInput{SQL: sql}); err != nil {
			t.Fatal(err)
		}
	}
	return app, opened.ID
}

func whole(t *testing.T, app *App, value string) string {
	t.Helper()
	got, err := app.Connections.LoadWholeValues([]string{value})
	if err != nil {
		t.Fatal(err)
	}
	return got[0]
}

func TestALongColumnCrossesTheBridgeAsItsFront(t *testing.T) {
	app, id := longValueApp(t)

	script, err := app.Queries.Run(id, QueryInput{RunID: "q", SQL: "SELECT * FROM docs", Shorten: true})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Connections.LoadTableRows(id, TablePageInput{
		RunID: "t", Table: "docs", Limit: longRows, Shorten: true,
		Filter: TableCriterionInput{Kind: criterionGroup},
	})
	if err != nil {
		t.Fatal(err)
	}

	for name, rows := range map[string][][]*string{"query": script.Rows, "table": page.Rows} {
		wire, err := json.Marshal(rows)
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) != longRows || len(wire) > longRows*2048 {
			t.Errorf("%s: %d rows crossed as %d bytes, want under %d", name, len(rows), len(wire), longRows*2048)
		}
		if got := whole(t, app, *rows[longRows-1][1]); got != longDocument {
			t.Errorf("%s: the whole value is %d bytes, want %d", name, len(got), len(longDocument))
		}
	}

	app.Connections.ReleaseValues("q")
	if _, err := app.Connections.LoadWholeValues([]string{*script.Rows[0][1]}); err == nil ||
		!strings.Contains(err.Error(), string(CodeValueGone)) {
		t.Errorf("a released value answered with %v, want %s", err, CodeValueGone)
	}
}

// A run that did not ask is what an AI agent and every read this app makes for itself is.
func TestAReadThatDidNotAskIsAnsweredWhole(t *testing.T) {
	app, id := longValueApp(t)

	script, err := app.Queries.Run(id, QueryInput{RunID: "q", SQL: "SELECT * FROM docs", MaxRows: 1})
	if err != nil {
		t.Fatal(err)
	}
	if got := *script.Rows[0][1]; got != longDocument {
		t.Fatalf("got %d bytes, want %d", len(got), len(longDocument))
	}
}

// The front of a value is what the grid holds, so a write or an export carrying one has to put the
// whole of it back — written as it stands it would cut the stored value short.
func TestAShortenedValueIsWrittenWhole(t *testing.T) {
	app, id := longValueApp(t)

	script, err := app.Queries.Run(id, QueryInput{
		RunID: "q", SQL: "SELECT * FROM docs", MaxRows: 1, Shorten: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	short := script.Rows[0][1]
	one := "1"

	if err := app.Connections.UpdateCell(id, CellEditInput{
		Table: "docs", Column: "body", Value: short, Key: map[string]string{"id": "1"},
	}); err != nil {
		t.Fatal(err)
	}
	if err := app.Connections.InsertRow(id, RowInsertInput{Table: "docs", Values: []RowValueInput{
		{Column: "id", Value: new("999")}, {Column: "body", Value: short},
	}}); err != nil {
		t.Fatal(err)
	}

	read, err := app.Queries.Run(id, QueryInput{SQL: "SELECT body FROM docs WHERE id IN (1, 999)"})
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range read.Rows {
		if *row[0] != longDocument {
			t.Errorf("wrote %d bytes, want %d", len(*row[0]), len(longDocument))
		}
	}

	export := ExportInput{Format: "csv", Columns: []string{"id", "body"}, Rows: [][]*string{{&one, short}}}
	if err := app.Connections.wholeRows(export.Rows); err != nil {
		t.Fatal(err)
	}
	if *export.Rows[0][1] != longDocument || *export.Rows[0][0] != "1" {
		t.Errorf("an export holds %d bytes, want %d", len(*export.Rows[0][1]), len(longDocument))
	}
}
