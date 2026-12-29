package app

import (
	"context"
	"errors"
	"time"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/history"
	"github.com/khanhsnd/vibe-db/internal/longvalue"
	"github.com/khanhsnd/vibe-db/internal/session"
	"github.com/khanhsnd/vibe-db/internal/snippet"
)

// statementTimeout is what a run with **nothing to stop it** is given. A run the reader can stop is
// given no deadline at all — see runDeadline.
const statementTimeout = 60 * time.Second

// runDeadline is how long a run is allowed, and a run carrying a **run id** is allowed as long as it
// takes. How long a statement runs is not knowable from here: a report over a year of rows, a
// migration, a `COUNT(*)` on a big table are all minutes of perfectly ordinary work, and a clock that
// cut them off would be doing the very thing Stop exists to let the reader decide. So the bound is
// the reader's own press (`Cancel`), which is `rowsTimeout`'s rule applied to a statement — a
// streamed read of every row is given no clock for the same reason.
//
// **Whose timeout it then is, is the server's**, which is where a limit on a long statement belongs:
// `max_execution_time`, `statement_timeout`, a query governor. Those are administered per database
// and per account, and this app second-guessing them from a laptop is how a statement that the
// server was happy to run came back as a failure.
//
// A run with no id has no Stop behind it — nothing on this side could end it — so it keeps a clock,
// exactly as an unbounded read that did not ask to be streamed does.
func runDeadline(runID string) time.Duration {
	if runID == "" {
		return statementTimeout
	}
	return noDeadline
}

type QueryAPI struct {
	apiContext

	sessions *session.Manager
	history  history.Repository
	// snippets is the statements the reader *named*, where history is the ones that ran. Both live
	// here because both are a statement kept — see snippet_api.go.
	snippets snippet.Repository
	log      *history.Log
	runs     *runRegistry
	// values holds what a result was too long to carry — see values.go.
	values *longvalue.Store
}

func NewQueryAPI(
	sessions *session.Manager,
	kept history.Repository,
	named snippet.Repository,
	log *history.Log,
	values *longvalue.Store,
) *QueryAPI {
	return &QueryAPI{
		apiContext: newAPIContext(),
		sessions:   sessions,
		history:    kept,
		snippets:   named,
		log:        log,
		runs:       newRunRegistry(),
		values:     values,
	}
}

// Run executes whatever the editor holds and blocks until it finishes, fails, or is cancelled.
// The text is cut into the statements it carries and they are run in order, stopping at the
// first the server rejects. Whatever becomes of it, the text is kept in the history log — see
// remember.
//
// How a rejection is reported depends on how many statements there were, and deliberately so:
//
//   - **One statement fails as a failure**, exactly as it always has, so the output panel shows
//     the server's own wording where the reader is already looking.
//   - **A script reports it as a message**, because the statements before it did run and saying
//     only "failed" would hide that. The rows shown are the last result set the script produced.
func (a *QueryAPI) Run(sessionID string, input QueryInput) (ScriptResult, error) {
	statements, err := a.sessions.Split(sessionID, input.SQL)
	if err != nil {
		return ScriptResult{}, wrapError(err)
	}
	if len(statements) == 0 {
		return ScriptResult{}, wrapError(domain.ErrEmptyStatement)
	}

	ctx, release := a.runs.begin(a.ctx, input.RunID, runDeadline(input.RunID))
	defer release()

	started := time.Now()
	script, failure := a.runScript(ctx, sessionID, input, statements)
	a.remember(sessionID, input, script, failure, time.Since(started))

	return script, failure
}

func (a *QueryAPI) runScript(
	ctx context.Context,
	sessionID string,
	input QueryInput,
	statements []string,
) (ScriptResult, error) {
	script := newScriptResult(len(statements))
	noting := newStatementLog(a.log, a.sessions, sessionID, input.Namespace)
	var affected int64

	// One shelf to a run, and in the store before the first row is: a row is on the screen, and may be
	// opened, while the read it came from is still going.
	shelf := shelfFor(input.Shorten, input.RunID)
	if shelf != nil {
		a.values.Put(shelf)
		defer a.values.Settle(shelf)
	}

	for at, statement := range statements {
		query := input.toDriver()
		query.SQL = statement
		if shelf != nil {
			query.Keep = shelf
		}
		var stream *resultStream
		if input.Stream && input.RunID != "" {
			stream = a.streamResult(input.RunID, at+1, shelf)
			query.Stream = &stream.RowStream
		}

		started := time.Now()
		result, err := a.sessions.Query(ctx, sessionID, query)
		elapsed := time.Since(started)
		// Before anything is said about it: a clock this app set is this app's failure, and the
		// history log gets the same wording the reader does — see stopped.
		err = stopped(ctx, err)
		noting.note(statement, elapsed, err)

		if err != nil {
			if len(statements) == 1 {
				return ScriptResult{}, wrapError(err)
			}
			script.Statements = append(script.Statements, failedStatement(statement, elapsed, err))
			return script, nil
		}

		if shelf != nil {
			shelf.KeepRows(result.Rows)
		}
		fetched, set := len(result.Rows), 0
		if stream != nil {
			stream.settle(&result)
			fetched, set = stream.sent, stream.set
		}

		script.Statements = append(script.Statements, ranStatement(statement, elapsed, fetched, result))
		// The rows shown are the last set a statement produced, so a script that ends in a
		// SELECT shows it and one that ends in an UPDATE keeps the last set it did return.
		if len(result.Columns) > 0 || len(statements) == 1 {
			script = ScriptResult{
				QueryResult: toQueryResultDTO(result, elapsed),
				Statements:  script.Statements,
				Set:         set,
				fetched:     fetched,
			}
		}
		// The rows are one statement's and the count is the whole script's: a script that ends in a
		// COMMIT changed what the statements above it did.
		affected += result.RowsAffected
		script.RowsAffected = affected
	}

	return script, nil
}

func newScriptResult(statements int) ScriptResult {
	return ScriptResult{
		QueryResult: toQueryResultDTO(driver.QueryResult{}, 0),
		Statements:  make([]StatementOutcome, 0, statements),
	}
}

func ranStatement(
	sql string,
	elapsed time.Duration,
	rows int,
	result driver.QueryResult,
) StatementOutcome {
	return StatementOutcome{
		SQL:          sql,
		Rows:         rows,
		RowsAffected: result.RowsAffected,
		ElapsedMs:    elapsed.Milliseconds(),
	}
}

// failedStatement carries the same code and wording a thrown failure would have, so a script's
// messages read exactly as the output panel does for one statement.
func failedStatement(sql string, elapsed time.Duration, err error) StatementOutcome {
	code, message := wireFields(err)
	return StatementOutcome{
		SQL:       sql,
		ElapsedMs: elapsed.Milliseconds(),
		ErrorCode: code,
		Error:     message,
	}
}

// wireFields is the code and the wording a failure would cross the wire with, for the two places
// that report one as data rather than by returning it.
func wireFields(err error) (string, string) {
	var wire wireError
	if errors.As(wrapError(err), &wire) {
		return string(wire.Code), wire.Message
	}
	return string(CodeInternal), err.Error()
}

// Review reads what a script is going to do, and what is already wrong with it, without sending
// any of it to the server. It answers two questions the editor asks continuously: which statements
// have to be confirmed before Execute may run them, and where the lexer can already prove
// something is wrong — an unclosed quote, a bracket with no partner.
//
// It is deliberately not a parser. Whether a clause is in the right order is the server's answer to
// give, and a client that guessed would be wrong often enough that a reader learned to ignore it —
// see sqlkit.Review. What each name stands for comes back too, and only where that is certain.
func (a *QueryAPI) Review(sessionID, sql string) (ScriptReview, error) {
	review, environment, err := a.sessions.Review(sessionID, sql)
	if err != nil {
		return ScriptReview{}, wrapError(err)
	}
	return toReviewDTO(review, environment), nil
}

// Format lays a script out and answers with it. Nothing a server would notice changes: only the
// whitespace between tokens and the case of unquoted keywords, since a string, a quoted name and a
// comment are single tokens written back byte for byte. A script the lexer cannot make sense of
// comes back exactly as it went in — Review is what says why.
func (a *QueryAPI) Format(sessionID, sql string) (string, error) {
	formatted, err := a.sessions.Format(sessionID, sql)
	if err != nil {
		return "", wrapError(err)
	}
	return formatted, nil
}

// RenameLocal renames the alias or the WITH name at a byte offset, everywhere it is used. It answers
// with the edits and changes nothing: a name that cannot be renamed for certain comes back as a
// refusal to show, which is an answer rather than an error.
func (a *QueryAPI) RenameLocal(sessionID, sql string, offset int, name string) (ScriptRename, error) {
	rename, err := a.sessions.RenameLocal(sessionID, sql, offset, name)
	if err != nil {
		return ScriptRename{}, wrapError(err)
	}
	return toRenameDTO(rename), nil
}

// ListHistory answers with the statements this app has run, newest first — one entry per statement
// of a namespace, however many times it has been run. It is every connection's, because a log
// filtered by the pane showing it can still say what a connection that has gone once did.
func (a *QueryAPI) ListHistory() ([]HistoryEntry, error) {
	entries, err := a.history.List()
	if err != nil {
		return nil, wrapError(err)
	}
	return toHistoryDTOs(entries), nil
}

// ClearHistory forgets every statement. There is no way to forget one: a log is what it is, and a
// reader who wants it gone wants it gone.
func (a *QueryAPI) ClearHistory() error {
	return wrapError(a.history.Clear())
}

// ListLog answers with the statements the app has run since it started, oldest first, and only the
// ones numbered past `after` — which is how the viewer asks for what it has not already drawn
// rather than being handed the whole log every second. Nothing here can fail: the log is memory,
// and a bound method that cannot fail does not pretend it can.
func (a *QueryAPI) ListLog(after int64) []LogEntry {
	return toLogDTOs(a.log.Since(after))
}

// ClearLog empties the viewer's log. It forgets nothing a server did and nothing the *history*
// holds — those are two different logs, kept for two different questions; see history.Log.
func (a *QueryAPI) ClearLog() {
	a.log.Clear()
}

// statementLog is where a run's statements are noted, and who ran them. The connection is read
// once for the whole run rather than once a statement: a session's name and engine cannot change
// while its statements do.
type statementLog struct {
	log *history.Log
	// who is every field of an entry that is the run's rather than the statement's.
	who domain.LogEntry
}

func newStatementLog(
	log *history.Log,
	sessions *session.Manager,
	sessionID string,
	ns Namespace,
) statementLog {
	who := domain.LogEntry{Database: ns.Database, Schema: ns.Schema}
	// A session that has gone leaves the line unnamed rather than unwritten. What ran is the fact
	// the log exists for, and it is not worth losing to a connection that closed underneath it.
	if opened, err := sessions.Get(sessionID); err == nil {
		who.Connection = opened.Profile.Name
		who.Engine = opened.Profile.Engine
	}
	return statementLog{log: log, who: who}
}

// note keeps one statement whatever became of it, a statement the server refused being the one a
// reader watching a log is most often looking for.
func (s statementLog) note(sql string, elapsed time.Duration, err error) {
	entry := s.who
	entry.RanAt = time.Now()
	entry.SQL = sql
	entry.ElapsedMs = elapsed.Milliseconds()
	if err != nil {
		_, entry.Error = wireFields(err)
	}
	s.log.Note(entry)
}

// remember keeps the text the reader executed whatever became of it, a rejected statement being
// among the likeliest to be wanted back. The outcome recorded is the run's as a whole: the rows the
// grid ended up with, and the wording of the statement it stopped at.
//
// A log that cannot be written is dropped rather than reported. It is not a failure the reader can
// act on, and it is certainly not one the query they just ran should be reported as; ListHistory is
// where a broken log says so.
func (a *QueryAPI) remember(
	sessionID string,
	input QueryInput,
	script ScriptResult,
	failure error,
	elapsed time.Duration,
) {
	opened, err := a.sessions.Get(sessionID)
	if err != nil {
		return
	}

	entry := domain.HistoryEntry{
		ProfileID:    opened.Profile.ID,
		Database:     input.Database,
		Schema:       input.Schema,
		SQL:          input.SQL,
		Rows:         script.fetched,
		RowsAffected: script.RowsAffected,
		ElapsedMs:    elapsed.Milliseconds(),
		RanAt:        time.Now(),
	}

	if failure != nil {
		entry.ErrorCode, entry.Error = wireFields(failure)
	} else if stopped, ok := script.stopped(); ok {
		entry.ErrorCode, entry.Error = stopped.ErrorCode, stopped.Error
	}

	_ = a.history.Append(entry)
}

// stopped is the statement a script stopped at, if it stopped at one.
func (s ScriptResult) stopped() (StatementOutcome, bool) {
	for _, statement := range s.Statements {
		if statement.Error != "" {
			return statement, true
		}
	}
	return StatementOutcome{}, false
}

// Cancel stops the run with this id. Unknown ids are ignored: the query may have
// finished between the click and this call.
func (a *QueryAPI) Cancel(runID string) {
	a.runs.cancel(runID)
}
