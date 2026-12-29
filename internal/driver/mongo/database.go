package mongo

import (
	"context"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

// CreateDatabaseSQL is what CreateDatabase will run, and is also what the dialog previews — one
// method spells it, so what is shown and what runs cannot drift apart. It is spelled in the shell
// rather than in SQL for the reason every statement in this adapter is: that is the language the
// reader would type it in.
//
// A database with no first collection previews nothing, because nothing is what runs: see declared.
func (s *session) CreateDatabaseSQL(spec driver.DatabaseSpec) []driver.DatabaseStatement {
	if spec.Name == "" || spec.FirstCollection == "" {
		return []driver.DatabaseStatement{}
	}

	return []driver.DatabaseStatement{{
		In:  spec.Name,
		SQL: "db.getSiblingDB(" + quote(spec.Name) + ").createCollection(" + quote(spec.FirstCollection) + ")",
	}}
}

func (s *session) CreateDatabase(ctx context.Context, spec driver.DatabaseSpec) error {
	if err := domain.RequireName("database", spec.Name); err != nil {
		return err
	}

	if spec.FirstCollection == "" {
		if err := checkDatabaseName(spec.Name); err != nil {
			return err
		}
		s.declared.add(spec.Name)
		return nil
	}

	ns := driver.Namespace{Database: spec.Name}
	return translateError(s.database(ns).CreateCollection(ctx, spec.FirstCollection))
}

func (s *session) DropDatabase(ctx context.Context, name string) error {
	if err := domain.RequireName("database", name); err != nil {
		return err
	}

	// The list is read first because it forgets whatever the server has since been given: what is
	// still declared after it exists nowhere but here, and there is nothing to ask a server to drop.
	if _, err := s.Databases(ctx); err != nil {
		return err
	}
	if s.declared.remove(name) {
		return nil
	}
	return translateError(s.database(driver.Namespace{Database: name}).Drop(ctx))
}

// DatabaseOptions has nothing to answer with. A MongoDB database is a namespace and nothing more —
// no owner, no template, no encoding, no locale, no tablespace, no extensions — so every list stays
// empty and the dialog then knows not to draw any of them. The one thing it offers besides the name is
// a first collection, which is a name the reader types rather than one the server has.
func (*session) DatabaseOptions(context.Context) (driver.DatabaseOptions, error) {
	return driver.DatabaseOptions{}, nil
}

// DropSchema has nothing to drop: a database here holds its collections directly.
func (*session) DropSchema(context.Context, driver.Namespace) error {
	return domain.Unsupported("dropping a schema: a MongoDB database holds its collections directly")
}
