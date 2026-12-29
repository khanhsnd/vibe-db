package mongo

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

func TestDeclaredDatabasesAreListedUntilTheServerHasThem(t *testing.T) {
	var d declared
	d.add("shop")
	d.add("shop")

	if got := d.with([]string{"admin", "zoo"}); !slices.Equal(got, []string{"admin", "shop", "zoo"}) {
		t.Errorf("with() = %v, want shop once and in order", got)
	}
	if got := d.with([]string{"admin", "shop"}); !slices.Equal(got, []string{"admin", "shop"}) {
		t.Errorf("with() = %v, want shop once", got)
	}
	// The server had it and somebody dropped it: it must not come back from the dead.
	if got := d.with([]string{"admin"}); !slices.Equal(got, []string{"admin"}) {
		t.Errorf("with() = %v, want admin alone", got)
	}
}

// No client is needed because nothing is sent, which is the point.
func TestCreateDatabaseWithoutACollectionSendsNothing(t *testing.T) {
	s := &session{}
	spec := driver.DatabaseSpec{Name: "shop"}

	if got := s.CreateDatabaseSQL(spec); len(got) != 0 {
		t.Errorf("CreateDatabaseSQL() = %v, want nothing", got)
	}
	if err := s.CreateDatabase(context.Background(), spec); err != nil {
		t.Fatalf("CreateDatabase() error = %v", err)
	}
	if got := s.declared.with(nil); !slices.Equal(got, []string{"shop"}) {
		t.Errorf("declared = %v, want shop", got)
	}
}

func TestCreateDatabaseRefusesANameTheServerWould(t *testing.T) {
	for _, name := range []string{"a b", "a.b", "a/b", "$a"} {
		var refused domain.StatementError
		err := (&session{}).CreateDatabase(context.Background(), driver.DatabaseSpec{Name: name})
		if !errors.As(err, &refused) {
			t.Errorf("CreateDatabase(%q) error = %v, want a StatementError", name, err)
		}
	}
}

func TestIsPrimaryOfRefusesAnotherSetAtTheSameAddress(t *testing.T) {
	secondary := member{SetName: "rs0", SetVersion: 3, Primary: "localhost:27017",
		Hosts: []string{"localhost:27017", "localhost:27018"}, Secondary: true}
	primary := member{SetName: "rs0", SetVersion: 3, Primary: "localhost:27017", Me: "localhost:27017",
		Hosts: secondary.Hosts, Writable: true}

	if !primary.isPrimaryOf(secondary) {
		t.Error("isPrimaryOf() = false for the set's own primary")
	}

	for name, change := range map[string]func(*member){
		"another set":     func(m *member) { m.SetName = "rs1" },
		"another config":  func(m *member) { m.SetVersion = 1 },
		"other members":   func(m *member) { m.Hosts = []string{"localhost:27017"} },
		"not the primary": func(m *member) { m.Writable = false },
		"another address": func(m *member) { m.Me = "db:27017" },
	} {
		other := primary
		change(&other)
		if other.isPrimaryOf(secondary) {
			t.Errorf("%s: isPrimaryOf() = true", name)
		}
	}
}
