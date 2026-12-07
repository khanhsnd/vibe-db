package sqlkit

import (
	"context"
	"database/sql"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"

	_ "modernc.org/sqlite"
)

func testTxn(t *testing.T, oneDatabase bool) *Txn {
	t.Helper()
	db, err := sql.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return &Txn{
		Pin:         func(ctx context.Context, _ driver.Namespace) (*sql.Conn, error) { return db.Conn(ctx) },
		OneDatabase: oneDatabase,
	}
}

// TestATransactionInOneDatabaseRefusesAnother is PostgreSQL's case: the connection reaches the
// database it was begun in and no other, so a statement for a second one is not sent.
func TestATransactionInOneDatabaseRefusesAnother(t *testing.T) {
	tx := testTxn(t, true)
	if err := tx.Begin(context.Background(), driver.Namespace{Database: "shop"}); err != nil {
		t.Fatal(err)
	}
	defer tx.Close()

	if _, _, err := tx.Acquire("billing"); !errors.Is(err, domain.ErrTransactionElsewhere) {
		t.Errorf("Acquire(other database) = %v, want ErrTransactionElsewhere", err)
	}
	open, release, err := tx.Acquire("shop")
	if err != nil || open == nil {
		t.Fatalf("Acquire(same database) = %v, %v", open, err)
	}
	release()
}

// TestATransactionOnEveryDatabaseTakesAny is MySQL's and SQL Server's: a name carries its database,
// so the one connection reaches all of them.
func TestATransactionOnEveryDatabaseTakesAny(t *testing.T) {
	tx := testTxn(t, false)
	if err := tx.Begin(context.Background(), driver.Namespace{Database: "shop"}); err != nil {
		t.Fatal(err)
	}
	defer tx.Close()

	open, release, err := tx.Acquire("billing")
	if err != nil || open == nil {
		t.Fatalf("Acquire(other database) = %v, %v", open, err)
	}
	release()
}

// TestStatementsOnATransactionTakeTurns is two tabs on one transaction: the second statement waits
// until the first has been handed back, because the connection answers one at a time.
func TestStatementsOnATransactionTakeTurns(t *testing.T) {
	tx := testTxn(t, false)
	if err := tx.Begin(context.Background(), driver.Namespace{}); err != nil {
		t.Fatal(err)
	}
	defer tx.Close()

	_, release, _ := tx.Acquire("")

	var second sync.WaitGroup
	got := make(chan struct{})
	second.Add(1)
	go func() {
		defer second.Done()
		_, again, _ := tx.Acquire("")
		close(got)
		again()
	}()

	select {
	case <-got:
		t.Fatal("a second statement was handed the connection while the first held it")
	case <-time.After(50 * time.Millisecond):
	}

	if !tx.InTransaction() {
		t.Error("InTransaction waited on, or lost, the statement in flight")
	}

	release()
	second.Wait()
}
