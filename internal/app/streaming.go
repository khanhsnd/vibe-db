package app

import (
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/driver/sqlkit"
	"github.com/khanhsnd/vibe-db/internal/longvalue"
)

// streamRows pushes a read to the frontend as it goes: its rows batch by batch, and its count on
// its own clock. Emitting is all either half does — both run on the goroutine doing the scan, so
// anything slower here is time the read spends waiting.
func (a *apiContext) streamRows(runID string, shelf *longvalue.Shelf) *driver.RowStream {
	return &driver.RowStream{
		Rows: func(batch [][]*string) {
			if shelf != nil {
				shelf.KeepRows(batch)
			}
			a.emit(a.ctx, EventRows, RowsBatch{RunID: runID, Rows: batch})
		},
		Counted: func(fetched int) {
			a.emit(a.ctx, EventRowsCounted, RowsCounted{RunID: runID, Fetched: fetched})
		},
	}
}

// resultStream is one statement's rows on their way to the window, and how many of them went. A
// script has one for each of its statements, told apart by `set`: the rows a script ends up showing
// are its last set, and which that is is only known once it has stopped.
type resultStream struct {
	driver.RowStream
	set  int
	sent int
	told bool
}

func (a *QueryAPI) streamResult(runID string, set int, shelf *longvalue.Shelf) *resultStream {
	rows := a.streamRows(runID, shelf)

	stream := &resultStream{set: set}
	stream.Counted = rows.Counted
	stream.Rows = func(batch [][]*string) {
		stream.sent += len(batch)
		rows.Rows(batch)
	}
	stream.Columns = func(columns []driver.Column) {
		stream.told = true
		a.emit(a.ctx, EventRowsColumns, RowsColumns{
			RunID: runID, Set: set, Columns: toColumnDTOs(columns),
		})
	}
	return stream
}

// settle hands over the rows of a driver that answered whole, so there is one way a streamed run's
// rows arrive whatever the engine — and never one JavaScript string of all of them.
func (s *resultStream) settle(result *driver.QueryResult) {
	if !s.told && len(result.Columns) > 0 {
		s.Columns(result.Columns)
	}
	for start := 0; start < len(result.Rows); start += sqlkit.BatchRows {
		s.Rows(result.Rows[start:min(start+sqlkit.BatchRows, len(result.Rows))])
	}
	result.Rows = [][]*string{}
}
