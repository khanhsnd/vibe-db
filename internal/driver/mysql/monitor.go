package mysql

import (
	"context"
	"strings"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/driver/sqlkit"
)

// What a MySQL server is doing, and what it was started with. Nothing here spells a kill: that is
// `sqlkit.Watch`'s, which this session embeds — `KILL QUERY` and `KILL CONNECTION` are flags on the
// dialect. What is here is three catalogue reads.
//
// **A thread is what MySQL calls a connection**, and `information_schema.processlist` is one row per
// thread the server holds. An account without `PROCESS` sees its own threads and no error, which is
// the honest answer to "what is this server doing" asked by somebody who may only see their own — the
// same arrangement the account list makes.

// Processes reads the thread list. `Statement` is the whole of what the thread is running: the column
// is `info`, which MySQL truncates only in `SHOW PROCESSLIST` and not here.
func (s *session) Processes(ctx context.Context) (driver.ProcessList, error) {
	const query = "SELECT id AS `ID`," +
		" user AS `User`," +
		" host AS `Host`," +
		" db AS `Database`," +
		" command AS `Command`," +
		" time AS `Time`," +
		" state AS `State`," +
		" info AS `Statement`" +
		" FROM information_schema.processlist" +
		" ORDER BY id"

	result, err := sqlkit.Read(ctx, s.db, query, 0, nil)
	if err != nil {
		return driver.ProcessList{}, translateError(err)
	}
	columns, rows := withConnectAttrs(result.Columns, result.Rows, s.connectAttrs(ctx))
	return driver.ProcessList{
		Columns: columns,
		Rows:    rows,
		Refs:    sqlkit.ProcessRefs(columns, rows, "ID", "", s.ownProcess(ctx)),
	}, nil
}

// connectAttr is what a client said about itself when it connected: the program it is, and the
// library it connected with. MySQL keeps neither in the process list — `host` is an address and
// nothing more — so they are read from `performance_schema.session_connect_attrs`, which is one row
// per attribute per thread.
type connectAttr struct {
	program, client, version string
}

// connectAttrs is a read of its own rather than a join, because the process list must not depend on
// it: `performance_schema` can be switched off, an account can lack the privilege to read it, and
// MariaDB leaves it off by default. Any of those is answered with no attributes and the list as it
// was, a column of who-is-what being worth less than the list it is in.
func (s *session) connectAttrs(ctx context.Context) map[string]connectAttr {
	const query = "SELECT PROCESSLIST_ID," +
		" MAX(CASE WHEN ATTR_NAME = 'program_name' THEN ATTR_VALUE END)," +
		" MAX(CASE WHEN ATTR_NAME = '_client_name' THEN ATTR_VALUE END)," +
		" MAX(CASE WHEN ATTR_NAME = '_client_version' THEN ATTR_VALUE END)" +
		" FROM performance_schema.session_connect_attrs" +
		" GROUP BY PROCESSLIST_ID"

	result, err := sqlkit.Read(ctx, s.db, query, 0, nil)
	if err != nil {
		return nil
	}
	attrs := make(map[string]connectAttr, len(result.Rows))
	for _, row := range result.Rows {
		if len(row) < 4 || row[0] == nil {
			continue
		}
		attrs[*row[0]] = connectAttr{program: attrText(row[1]), client: attrText(row[2]), version: attrText(row[3])}
	}
	return attrs
}

// withConnectAttrs puts `Program` and `Client` beside `Host`, which is where a reader looks for who a
// thread is. The two columns are there whether or not anything filled them, so the list has the same
// shape on a server that keeps no attributes; a thread the server named nothing for has empty cells.
func withConnectAttrs(
	columns []driver.Column,
	rows [][]*string,
	attrs map[string]connectAttr,
) ([]driver.Column, [][]*string) {
	idAt, hostAt := -1, -1
	for i, column := range columns {
		switch column.Name {
		case "ID":
			idAt = i
		case "Host":
			hostAt = i
		}
	}
	if idAt < 0 || hostAt < 0 {
		return columns, rows
	}
	at := hostAt + 1

	added := []driver.Column{
		{Name: "Program", Type: "varchar", FullType: "varchar", Nullable: true},
		{Name: "Client", Type: "varchar", FullType: "varchar", Nullable: true},
	}
	out := make([]driver.Column, 0, len(columns)+len(added))
	out = append(append(append(out, columns[:at]...), added...), columns[at:]...)

	joined := make([][]*string, 0, len(rows))
	for _, row := range rows {
		var program, client *string
		if idAt < len(row) && row[idAt] != nil {
			if attr, ok := attrs[*row[idAt]]; ok {
				program = orNil(attr.program)
				client = orNil(strings.TrimSpace(attr.client + " " + attr.version))
			}
		}
		cut := min(at, len(row))
		next := make([]*string, 0, len(row)+2)
		next = append(append(append(next, row[:cut]...), program, client), row[cut:]...)
		joined = append(joined, next)
	}
	return out, joined
}

func attrText(cell *string) string {
	if cell == nil {
		return ""
	}
	return *cell
}

func orNil(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

// ownProcess is the thread this read came back on, which is what marks a row as one of ours. It is a
// read of its own rather than a column of the list above, so the grid draws what a reader would see
// in any other client; and it answers with nothing rather than an error, a mark being worth less than
// the list it is on.
func (s *session) ownProcess(ctx context.Context) string {
	var id string
	if err := s.db.QueryRowContext(ctx, "SELECT CONNECTION_ID()").Scan(&id); err != nil {
		return ""
	}
	return id
}

// ServerStatus is what the server has counted since it started, and is asked **globally**: the
// session's own counters are the counters of one pooled connection, which is not a fact about the
// server at all.
func (s *session) ServerStatus(ctx context.Context) (driver.ServerFacts, error) {
	return s.facts(ctx, "SHOW GLOBAL STATUS")
}

func (s *session) ServerVariables(ctx context.Context) (driver.ServerFacts, error) {
	return s.facts(ctx, "SHOW GLOBAL VARIABLES")
}

// facts is either of the two reads above: both answer with MySQL's own two columns,
// `Variable_name` and `Value`, which is what a reader of this engine already knows them by.
func (s *session) facts(ctx context.Context, query string) (driver.ServerFacts, error) {
	result, err := sqlkit.Read(ctx, s.db, query, 0, nil)
	if err != nil {
		return driver.ServerFacts{}, translateError(err)
	}
	return driver.ServerFacts{Columns: result.Columns, Rows: result.Rows}, nil
}

// mysqlMetrics is which of `SHOW GLOBAL STATUS`'s several hundred numbers the four charts are drawn
// from, and what each is called on one. MySQL is the easiest of the six: every number here is in the
// one list the Status pane already draws, so this read is that read with a table run over it.
//
// The throughput panel is `Innodb_rows_*` rather than `Com_select` and friends, and the difference is
// the whole point of that panel: a `Com_select` is somebody *asking*, and a row read is what the
// server actually moved to answer them. A server on another storage engine reports none of the four,
// and the panel is empty rather than flat — see `driver.PickMetrics`.
var mysqlMetrics = []driver.MetricSpec{
	{Panel: domain.MetricSessions, Name: "Threads_connected", Label: "Connected",
		Kind: domain.MetricGauge, Unit: domain.MetricCount},
	{Panel: domain.MetricSessions, Name: "Threads_running", Label: "Running",
		Kind: domain.MetricGauge, Unit: domain.MetricCount},
	{Panel: domain.MetricSessions, Name: "Threads_cached", Label: "Cached",
		Kind: domain.MetricGauge, Unit: domain.MetricCount},

	{Panel: domain.MetricTraffic, Name: "Bytes_received", Label: "Received from clients",
		Kind: domain.MetricCounter, Unit: domain.MetricBytes},
	{Panel: domain.MetricTraffic, Name: "Bytes_sent", Label: "Sent to clients",
		Kind: domain.MetricCounter, Unit: domain.MetricBytes},

	{Panel: domain.MetricQueries, Name: "Questions", Label: "Statements",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
	{Panel: domain.MetricQueries, Name: "Slow_queries", Label: "Slow",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
	{Panel: domain.MetricQueries, Name: "Com_commit", Label: "Commits",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
	{Panel: domain.MetricQueries, Name: "Com_rollback", Label: "Rollbacks",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},

	{Panel: domain.MetricThroughput, Name: "Innodb_rows_read", Label: "Rows read",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
	{Panel: domain.MetricThroughput, Name: "Innodb_rows_inserted", Label: "Rows inserted",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
	{Panel: domain.MetricThroughput, Name: "Innodb_rows_updated", Label: "Rows updated",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
	{Panel: domain.MetricThroughput, Name: "Innodb_rows_deleted", Label: "Rows deleted",
		Kind: domain.MetricCounter, Unit: domain.MetricCount},
}

// ServerMetrics is the four charts' numbers, all of them out of the one global status. It is asked
// globally for the reason ServerStatus is: a session's own counters are one pooled connection's.
func (s *session) ServerMetrics(ctx context.Context) (driver.ServerMetrics, error) {
	facts, err := s.facts(ctx, "SHOW GLOBAL STATUS")
	if err != nil {
		return driver.ServerMetrics{}, err
	}

	pairs := driver.MetricPairs(facts.Columns, facts.Rows, "Variable_name", "Value")
	return driver.ServerMetrics{Metrics: driver.PickMetrics(mysqlMetrics, pairs)}, nil
}
