package mysql

import (
	"context"
	"database/sql"
	sqldriver "database/sql/driver"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/driver/sqlkit"
)

// rowReturning lists the statements MySQL answers with a result set. Anything else
// goes through Exec so the affected-row count survives.
var rowReturning = map[string]bool{
	"analyze":  true,
	"call":     true,
	"check":    true,
	"desc":     true,
	"describe": true,
	"explain":  true,
	"select":   true,
	"show":     true,
	"table":    true,
	"values":   true,
	"with":     true,
}

func (s *session) Query(ctx context.Context, query driver.Query) (driver.QueryResult, error) {
	statement := sqlkit.TrimStatement(query.SQL)
	if statement == "" {
		return driver.QueryResult{}, domain.ErrEmptyStatement
	}
	// A typed BEGIN, COMMIT or ROLLBACK is the session's transaction and not a pooled connection's.
	if result, ran, err := s.Typed(ctx, query.Namespace, statement); ran {
		return result, err
	}

	// A pooled connection is pinned for the call so USE applies to the statement.
	conn, release, err := s.Pinned(ctx, query.Namespace)
	if err != nil {
		return driver.QueryResult{}, err
	}
	defer release()

	// A plan is read **before** the statement runs. Asking afterwards would ask about a server the
	// statement has already changed: what `DELETE FROM t` was going to do is not what the optimizer
	// says it would do once the rows are gone.
	var plan *driver.Plan
	if query.Explain {
		plan = explainPlan(ctx, conn, statement)
	}

	result, err := s.execute(ctx, conn, query, statement)
	if err != nil {
		return driver.QueryResult{}, err
	}

	result.Plan = plan
	return result, nil
}

// execute runs the statement down whichever of the two paths it belongs on: the one that answers
// with rows, or the one that answers with a count.
func (s *session) execute(
	ctx context.Context,
	conn sqlkit.Queryer,
	query driver.Query,
	statement string,
) (driver.QueryResult, error) {
	if !rowReturning[sqlkit.LeadingKeyword(statement)] {
		result, err := sqlkit.Exec(ctx, conn, statement)
		if err != nil {
			return driver.QueryResult{}, translateError(err)
		}
		return result, nil
	}

	result, err := sqlkit.ReadAs(ctx, conn, statement, sqlkit.Reading{
		MaxRows: query.MaxRows,
		Stream:  query.Stream,
		Keep:    query.Keep,
	})
	if err != nil {
		return driver.QueryResult{}, translateError(err)
	}

	s.attachSource(ctx, query.Namespace, statement, &result)
	return result, nil
}

// attachSource marks a result writable. The grid needs the table to address a row and the
// primary key to identify it, and the wire format carries neither: database/sql reports a
// column's type but not the table it came from. Whatever cannot be proven stays read-only.
func (s *session) attachSource(
	ctx context.Context,
	ns driver.Namespace,
	statement string,
	result *driver.QueryResult,
) {
	found, ok := dialect.ParseSource(statement)
	if !ok {
		return
	}

	if found.Namespace != "" {
		ns.Database = found.Namespace
	}
	if ns.Database == "" {
		return
	}

	stored, err := s.columns(ctx, ns, found.Table)
	if err != nil {
		return
	}

	keys := sqlkit.PrimaryKeyNames(stored)
	if len(keys) == 0 || !sqlkit.MergeSchema(result.Columns, stored, keys) {
		return
	}

	result.Namespace, result.Table = ns, found.Table
}

// pinned holds one pooled connection for the call and puts it in a database, so an unqualified name
// in the statement resolves there.
//
// **Every pinned connection is put somewhere**, the profile's own database when the call names none.
// A pooled connection keeps the last `USE` anybody ran on it — a definition saved in one database, a
// reader's own `USE` in a query tab — and handing it out as it stood would run a statement that
// named no database in whichever one that was. MySQL has no statement that leaves a database, so on
// a profile that opened in none a connection found inside one is thrown away rather than reused.
func (s *session) pinned(ctx context.Context, ns driver.Namespace) (*sql.Conn, error) {
	target := ns.Database
	if target == "" {
		target = s.home
	}

	for attempt := 0; ; attempt++ {
		conn, err := s.db.Conn(ctx)
		if err != nil {
			return nil, translateError(err)
		}

		if target != "" {
			if _, err := conn.ExecContext(ctx, "USE "+dialect.QuoteIdent(target)); err != nil {
				conn.Close()
				return nil, translateError(err)
			}
			return conn, nil
		}

		var current sql.NullString
		if err := conn.QueryRowContext(ctx, "SELECT DATABASE()").Scan(&current); err != nil {
			conn.Close()
			return nil, translateError(err)
		}
		if !current.Valid || attempt >= maxOpenConns {
			return conn, nil
		}
		discard(conn)
	}
}

// discard gives a connection back to be closed rather than pooled.
func discard(conn *sql.Conn) {
	conn.Raw(func(any) error { return sqldriver.ErrBadConn })
	conn.Close()
}
