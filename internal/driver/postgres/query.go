package postgres

import (
	"context"
	"database/sql"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/driver/sqlkit"
)

// rowReturning lists the statements PostgreSQL answers with a result set whatever else they
// say. Anything else goes through Exec so the affected-row count survives.
var rowReturning = map[string]bool{
	"explain": true,
	"select":  true,
	"show":    true,
	"table":   true,
	"values":  true,
	"with":    true,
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

	// A pooled connection is pinned for the call so the search path applies to the statement.
	conn, release, err := s.Pinned(ctx, query.Namespace)
	if err != nil {
		return driver.QueryResult{}, err
	}
	defer release()

	// A plan is read **before** the statement runs. Asking afterwards would ask about a server the
	// statement has already changed: what `DELETE FROM t` was going to do is not what the planner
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
	if !returnsRows(statement) {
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

// returnsRows decides which of the two paths a statement takes. An INSERT, UPDATE or DELETE
// answers with rows only when it carries a RETURNING clause, so the leading keyword alone
// cannot settle it the way it can for MySQL.
func returnsRows(statement string) bool {
	return rowReturning[sqlkit.LeadingKeyword(statement)] ||
		dialect.HasClause(statement, "returning")
}

// attachSource marks a result writable. The grid needs the table to address a row and the
// primary key to identify it, and the wire format carries neither: database/sql reports a
// column's type but not the table it came from. Whatever cannot be proven stays read-only.
//
// A statement can name its own schema but never its own database, since the session cannot
// leave the one it was opened with.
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
		ns.Schema = found.Namespace
	}
	if ns.Schema == "" {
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

// pinned holds one pooled connection for the call and points its search path at the chosen
// schema, so an unqualified table name in the statement resolves there. pg_catalog stays
// searchable whatever the path says, so built-in functions still resolve.
func (s *session) pinned(ctx context.Context, ns driver.Namespace) (*sql.Conn, error) {
	db, err := s.pool(ns.Database)
	if err != nil {
		return nil, err
	}

	conn, err := db.Conn(ctx)
	if err != nil {
		return nil, translateError(err)
	}
	// A pooled connection keeps the last search path anybody set on it, so one that names no
	// schema is put back on the default rather than handed out where somebody else left it.
	statement := "SET search_path TO DEFAULT"
	if ns.Schema != "" {
		statement = "SET search_path TO " + dialect.QuoteIdent(ns.Schema)
	}
	if _, err := conn.ExecContext(ctx, statement); err != nil {
		conn.Close()
		return nil, translateError(err)
	}
	return conn, nil
}
