package mongo

import (
	"context"
	"errors"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

// secondaryEnv names a **secondary** of a replica set, which is the one server that can show what
// this file is about. It is a variable of its own, and the test is not called `TestLive…`, because
// CI's live run has a single server and refuses a run in which anything skipped.
//
//	VIBE_MONGO_SECONDARY=127.0.0.1:27102 go test ./internal/driver/mongo -run TestSecondary -v
const secondaryEnv = "VIBE_MONGO_SECONDARY"

func openSecondary(t *testing.T, access domain.Access) driver.Session {
	t.Helper()

	dsn := os.Getenv(secondaryEnv)
	if dsn == "" {
		t.Skipf("%s is not set; see docs/development.md", secondaryEnv)
	}

	profile, creds := liveProfile(t, dsn)
	profile.Access = access
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	opened, err := New().Open(ctx, profile, creds, nil)
	if err != nil {
		t.Fatalf("Open() error = %v", err)
	}
	t.Cleanup(func() { _ = opened.Close() })
	return opened
}

func TestSecondaryIsFollowedToItsPrimary(t *testing.T) {
	ctx := context.Background()
	opened := openSecondary(t, domain.AccessReadWrite)

	const name = "vibe_db_replica_test"
	spec := driver.DatabaseSpec{Name: name, FirstCollection: "seed"}
	if err := opened.CreateDatabase(ctx, spec); err != nil {
		t.Fatalf("CreateDatabase() error = %v", err)
	}
	t.Cleanup(func() {
		if err := opened.DropDatabase(ctx, name); err != nil {
			t.Errorf("DropDatabase() error = %v", err)
		}
	})

	names, err := opened.Databases(ctx)
	if err != nil {
		t.Fatalf("Databases() error = %v", err)
	}
	if !slices.Contains(names, name) {
		t.Errorf("Databases() = %v, want %s in it", names, name)
	}
}

// A read-only connection has nothing to ask a primary for, and somebody pointing one at a secondary
// is keeping its reads off the primary on purpose.
func TestSecondaryIsKeptByAReadOnlyConnection(t *testing.T) {
	opened := openSecondary(t, domain.AccessReadOnly)

	err := opened.CreateDatabase(context.Background(),
		driver.DatabaseSpec{Name: "vibe_db_replica_test", FirstCollection: "seed"})
	if !errors.Is(err, domain.ErrNotPrimary) {
		t.Fatalf("CreateDatabase() error = %v, want ErrNotPrimary", err)
	}
}
