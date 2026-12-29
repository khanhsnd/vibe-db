package app

// The two events of a streamed read. A read of every row of a large table cannot be answered in
// one piece — a bound method's result crosses the bridge as a single JavaScript string — so
// LoadTableRows answers such a request with its columns alone and pushes the rest.
//
// They are two events rather than one because they travel at different rates, which is the whole
// point: rows go out in batches of `sqlkit.BatchRows`, and those land on round counts, while the
// count goes out on `sqlkit.CountEvery` so a reader watching it sees the number the read has truly
// reached and sees it climb rather than step.
const (
	EventRows        = "rows:batch"
	EventRowsCounted = "rows:counted"

	// EventRowsColumns opens one result set of a query's run, before the first of its rows. A table
	// read has no need of it: it has one set, and answers with the columns itself.
	EventRowsColumns = "rows:columns"
)

// RowsColumns is the header of a result set, and which of its script's statements answered with it.
// Every batch after it is that set's until the next one of these. The same set may be told again with
// more columns on the end — see driver.RowStream.
type RowsColumns struct {
	RunID   string        `json:"runId"`
	Set     int           `json:"set"`
	Columns []TableColumn `json:"columns"`
}

// RowsBatch is the rows a streamed read has just produced, in the order it produced them.
type RowsBatch struct {
	RunID string      `json:"runId"`
	Rows  [][]*string `json:"rows"`
}

// RowsCounted is how many rows a streamed read has produced so far — every row of it, not only
// the ones in the last batch.
type RowsCounted struct {
	RunID   string `json:"runId"`
	Fetched int    `json:"fetched"`
}

// EventToolLine is one line an engine's own dump or restore program printed, pushed the moment it
// printed it. The call itself answers with the whole log as well, so a dialog opened on a finished
// run misses nothing — but a dump of a hundred gigabytes says nothing for an hour if nobody is
// listening while it runs, which is exactly the run a reader wants to watch.
const EventToolLine = "tool:line"

// ToolLine is that line, and which run printed it.
type ToolLine struct {
	RunID string `json:"runId"`
	Text  string `json:"text"`
}

// EventTaskRun is a scheduled job starting or ending, pushed both times.
//
// It is pushed rather than polled because a schedule fires when it fires: a reader with the list open
// at two in the morning is exactly the reader who wants to watch it happen, and a list that only
// changed when it was re-read would be a list that lied for as long as nobody touched it.
const EventTaskRun = "task:run"

// TaskEvent is that firing. `Running` true is a job that has just started, and its `Run` is empty —
// there being nothing yet to say about it.
type TaskEvent struct {
	TaskID  string  `json:"taskId"`
	Running bool    `json:"running"`
	Run     TaskRun `json:"run"`
}

// EventTransfers is the transfer queue as the panel draws it, pushed while anything is moving.
//
// It is pushed rather than polled for the reason a scheduled job's firing is: a reader watching a
// forty-gigabyte download deserves a number that moves, and a panel that only changed when it was
// re-read would be a panel that lied between reads. It carries the whole report rather than a delta
// because the report is already bounded — a handful of jobs and the files in flight — and a delta
// would be a second shape to keep in step with the first.
const EventTransfers = "transfers:report"
