package sqlkit

import (
	"context"
	"database/sql"
	"errors"
	"sync"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

// Txn is the whole of driver.Transaction for a `database/sql` adapter, and it is here for the
// reason DDL and Data are: nothing about holding one open varies by engine once the pinning is
// the adapter's. An adapter embeds it, hands it the same `pinned` that DDL is given, and gets
// Begin, Commit, Rollback and InTransaction without writing any of them.
//
// A transaction is **one connection**, taken out of the pool and kept until it ends. That is what
// makes it real: rows written inside it exist on that connection alone, so every statement of the
// session has to run there while it lasts or the reader would be shown a table their own writes
// are missing from. The two seams that make that true are Queryer, which DDL and Data ask before
// they reach for a pool, and Pinned, which is what the query path and a definition run on.
//
// Every method is safe on a nil receiver, so a Data or a DDL built without one — which is every
// test of the spelling — simply never has a transaction.
type Txn struct {
	// Dialect is read for one thing alone: which typed statements are a transaction's — see Typed.
	Dialect Dialect
	// Pin takes one pooled connection and puts it inside a namespace, exactly as DDL.Pin does; it
	// is the adapter's own `pinned` in all five. An engine with nothing to pin still supplies it,
	// because a transaction needs the connection whether or not there is a namespace to be in.
	Pin func(ctx context.Context, ns driver.Namespace) (*sql.Conn, error)
	// Translate is the adapter's error map, since what a server says about a commit is said in
	// this engine's own words.
	Translate func(error) error
	// OneDatabase says the connection a transaction holds can reach the database it was begun in
	// and no other — PostgreSQL's, where a name stops at the schema and every database is a pool
	// of its own. A statement aimed at another database while one is open is refused
	// (`domain.ErrTransactionElsewhere`) rather than run in the wrong one under the right name.
	OneDatabase bool

	// mu guards the three fields below and is never held across a network call, so asking
	// InTransaction never waits on a server.
	mu       sync.Mutex
	conn     *sql.Conn
	tx       *sql.Tx
	database string
	// beginning holds the place of a Begin that is still taking its connection, so a second one
	// is refused without the first holding mu while it waits.
	beginning bool

	// use is held for as long as one statement is on the transaction's connection. A connection
	// answers one statement at a time and two tabs share one transaction, so without it a page
	// being read and a cell being written would talk over each other on the wire.
	use sync.Mutex
}

// Begin takes the connection the transaction will live on and starts one on it. The namespace is
// the one the reader is looking at, so an unqualified name inside the transaction resolves where
// they expect — the same reason a definition is run inside its namespace rather than named into one.
func (t *Txn) Begin(ctx context.Context, ns driver.Namespace) error {
	return t.begin(ctx, ns, nil)
}

func (t *Txn) begin(ctx context.Context, ns driver.Namespace, options *sql.TxOptions) error {
	t.mu.Lock()
	if t.tx != nil || t.beginning {
		t.mu.Unlock()
		return domain.ErrTransactionActive
	}
	t.beginning = true
	t.mu.Unlock()

	conn, tx, err := t.open(ctx, ns, options)

	t.mu.Lock()
	defer t.mu.Unlock()
	t.beginning = false
	if err != nil {
		return err
	}
	t.conn, t.tx, t.database = conn, tx, ns.Database
	return nil
}

func (t *Txn) open(
	ctx context.Context,
	ns driver.Namespace,
	options *sql.TxOptions,
) (*sql.Conn, *sql.Tx, error) {
	conn, err := t.Pin(ctx, ns)
	if err != nil {
		return nil, nil, err
	}

	// The context a reader pressed Begin with ends when the press is answered, and database/sql
	// rolls a transaction back the moment the context it was begun on ends. So it is begun on one
	// that never does: the press's deadline still bounds taking the connection, above, and the
	// transaction lives until Commit or Rollback, which is the whole of what one is.
	tx, err := conn.BeginTx(context.WithoutCancel(ctx), options)
	if err != nil {
		conn.Close()
		return nil, nil, t.fail(err)
	}
	return conn, tx, nil
}

func (t *Txn) Commit(context.Context) error {
	return t.end((*sql.Tx).Commit)
}

// Rollback on a connection that has been cut answers success, because what it asked for has
// happened: a server drops every transaction a lost connection held. A Commit on one does **not** —
// the writes are gone, and saying otherwise is the one lie this half must never tell.
func (t *Txn) Rollback(context.Context) error {
	err := t.end((*sql.Tx).Rollback)
	if errors.Is(err, domain.ErrConnectionLost) {
		return nil
	}
	return err
}

func (t *Txn) InTransaction() bool {
	if t == nil {
		return false
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.tx != nil
}

// Acquire is the open transaction for one statement aimed at a database, and the way to hand it
// back; nil, with nothing to hand back, where none is open. It is what DDL, Data, Auth, Watch and
// Profile ask before they reach for a pool, and the nil is the whole switch: a session with
// nothing open runs exactly as it did before this existed.
//
// The release has to be called once the statement's rows are read — not when it was sent — because
// until then the connection is still answering it.
func (t *Txn) Acquire(database string) (Queryer, func(), error) {
	if t == nil {
		return nil, nil, nil
	}

	t.mu.Lock()
	tx, bound := t.tx, t.database
	t.mu.Unlock()

	if tx == nil {
		return nil, nil, nil
	}
	if t.OneDatabase && database != "" && database != bound {
		return nil, nil, domain.ErrTransactionElsewhere
	}

	t.use.Lock()
	return tx, t.use.Unlock, nil
}

// Pinned hands back what a statement runs on and the way to give it back: the open transaction,
// held for this statement alone, or a connection out of the pool put inside the namespace, which is
// released by being closed. It is what the query path and a definition go through, so neither has
// to know which of the two it got.
func (t *Txn) Pinned(ctx context.Context, ns driver.Namespace) (Queryer, func(), error) {
	open, release, err := t.Acquire(ns.Database)
	if err != nil {
		return nil, nil, err
	}
	if open != nil {
		return open, release, nil
	}

	conn, err := t.Pin(ctx, ns)
	if err != nil {
		return nil, nil, err
	}
	return conn, func() { conn.Close() }, nil
}

// Exec runs one statement inside the open transaction, and answers false — having run nothing —
// where none is open, so the caller runs it through its own pool. It is the whole of the `exec`
// each half writes.
func (t *Txn) Exec(ctx context.Context, database, statement string, args ...any) (bool, error) {
	open, release, err := t.Acquire(database)
	if err != nil || open == nil {
		return false, err
	}
	defer release()

	if _, err := open.ExecContext(ctx, statement, args...); err != nil {
		return true, t.fail(err)
	}
	return true, nil
}

// Close rolls back whatever is still open and gives the connection back. It is what a session's
// own Close calls first: a transaction nobody can reach any more is one the server would hold
// every one of its locks for until the connection died.
func (t *Txn) Close() {
	if t == nil {
		return
	}

	t.use.Lock()
	defer t.use.Unlock()
	t.mu.Lock()
	defer t.mu.Unlock()

	if t.tx == nil {
		return
	}
	t.tx.Rollback()
	t.conn.Close()
	t.tx, t.conn, t.database = nil, nil, ""
}

// end finishes the transaction whichever way it was asked to, and gives the connection back either
// way: a commit the server refused has still ended the transaction, and holding the connection on
// after it would leave the session unable to begin another.
//
// It waits for the statement already on the connection, if there is one, so a Commit pressed while
// a page is still arriving commits after it rather than underneath it.
func (t *Txn) end(finish func(*sql.Tx) error) error {
	t.use.Lock()
	defer t.use.Unlock()
	t.mu.Lock()
	defer t.mu.Unlock()

	if t.tx == nil {
		return domain.ErrNoTransaction
	}

	tx, conn := t.tx, t.conn
	t.tx, t.conn, t.database = nil, nil, ""

	err := finish(tx)
	conn.Close()
	return t.fail(err)
}

func (t *Txn) fail(err error) error {
	if err == nil || t.Translate == nil {
		return err
	}
	return t.Translate(err)
}
