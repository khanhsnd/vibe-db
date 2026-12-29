package app

import (
	"context"
	"errors"
	"testing"
)

// streamed is what a run pushed at the window: each set's header, and the rows under it.
type streamed struct {
	columns map[int][]TableColumn
	rows    map[int][][]*string
	set     int
	batches int
}

// watch stands in for the window. `each` sees every batch as it arrives, while the run is going.
func watch(app *App, each func()) *streamed {
	seen := &streamed{columns: map[int][]TableColumn{}, rows: map[int][][]*string{}}
	app.Queries.emit = func(_ context.Context, _ string, data ...any) {
		switch event := data[0].(type) {
		case RowsColumns:
			seen.set = event.Set
			seen.columns[event.Set] = event.Columns
		case RowsBatch:
			seen.batches++
			seen.rows[seen.set] = append(seen.rows[seen.set], event.Rows...)
			if each != nil {
				each()
			}
		}
	}
	return seen
}

const manyRows = `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 12000) SELECT i FROM n`

func TestAStreamedRunReadsEveryRowAndAnswersWithNone(t *testing.T) {
	app, id := longValueApp(t)
	seen := watch(app, nil)

	script, err := app.Queries.Run(id, QueryInput{RunID: "q", SQL: manyRows, MaxRows: AllRows, Stream: true})
	if err != nil {
		t.Fatal(err)
	}
	if len(script.Rows) != 0 || script.Truncated || script.Set != 1 {
		t.Errorf("answered with %d rows, truncated %v, set %d", len(script.Rows), script.Truncated, script.Set)
	}
	if len(seen.rows[1]) != 12000 || len(seen.columns[1]) != 1 || seen.batches < 3 {
		t.Errorf("streamed %d rows in %d batches under %v", len(seen.rows[1]), seen.batches, seen.columns[1])
	}
	if script.Statements[0].Rows != 12000 {
		t.Errorf("the statement says %d rows", script.Statements[0].Rows)
	}
	entries, err := app.Queries.ListHistory()
	if err != nil || entries[0].Rows != 12000 {
		t.Errorf("the history says %d rows, %v", entries[0].Rows, err)
	}
}

func TestAScriptNamesTheSetItsRowsAre(t *testing.T) {
	app, id := longValueApp(t)
	seen := watch(app, nil)

	script, err := app.Queries.Run(id, QueryInput{
		RunID: "q", MaxRows: AllRows, Stream: true, Shorten: true,
		SQL: `SELECT 'first'; SELECT body FROM docs LIMIT 2; UPDATE docs SET id = id; SELECT * FROM nowhere`,
	})
	if err != nil {
		t.Fatal(err)
	}
	if script.Set != 2 || len(seen.rows[2]) != 2 || *seen.rows[1][0][0] != "first" {
		t.Fatalf("set %d, sets streamed %v", script.Set, seen.rows)
	}
	if got := whole(t, app, *seen.rows[2][0][0]); got != longDocument {
		t.Errorf("a long value came back as %d bytes", len(got))
	}
}

func TestAStoppedRunLeavesItsRowsAnswerable(t *testing.T) {
	app, id := longValueApp(t)
	first := ""
	var seen *streamed
	seen = watch(app, func() {
		if first == "" {
			// Opened while the read is still going, which is what the first rows are shown for.
			first = whole(t, app, *seen.rows[1][0][0])
			app.Queries.Cancel("q")
		}
	})

	_, err := app.Queries.Run(id, QueryInput{
		RunID: "q", MaxRows: AllRows, Stream: true, Shorten: true,
		SQL: `SELECT a.body, b.id FROM docs a, docs b, docs c`,
	})
	var wire wireError
	if !errors.As(err, &wire) || wire.Code != CodeQueryCancelled {
		t.Fatalf("err = %v, want a cancelled run", err)
	}
	if first != longDocument {
		t.Errorf("mid-run a long value came back as %d bytes", len(first))
	}
	if got := whole(t, app, *seen.rows[1][0][0]); got != longDocument {
		t.Errorf("after the stop a long value came back as %d bytes", len(got))
	}
}
