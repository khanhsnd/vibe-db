package mongo

import (
	"slices"
	"strings"
	"sync"

	"github.com/khanhsnd/vibe-db/internal/domain"
)

// declared is the databases the reader has named and the server does not have yet.
//
// **MongoDB has no CREATE DATABASE**, and a database holding no collection does not exist on it. So
// one made without a first collection is a name this session remembers — the shell's own `use shop` —
// and it is drawn in the tree so a collection can be made in it, which is the moment the server
// learns of it. It is the session's and goes with it: nothing was ever stored anywhere.
//
// The zero value is ready to use. A session is called from several goroutines at once.
type declared struct {
	mu    sync.Mutex
	names []string
}

func (d *declared) add(name string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if !slices.Contains(d.names, name) {
		d.names = append(d.names, name)
	}
}

// remove forgets one, and says whether it was here to forget.
func (d *declared) remove(name string) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	at := slices.Index(d.names, name)
	if at < 0 {
		return false
	}
	d.names = slices.Delete(d.names, at, at+1)
	return true
}

// with is the server's own list and whatever is still only declared, in name order. A name the
// server now has is forgotten here, so dropping that database later does not bring it back.
func (d *declared) with(existing []string) []string {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.names = slices.DeleteFunc(d.names, func(name string) bool {
		return slices.Contains(existing, name)
	})

	all := slices.Concat(existing, d.names)
	slices.Sort(all)
	return all
}

// maxDatabaseName is the server's own limit, in bytes.
const maxDatabaseName = 63

// checkDatabaseName is the server's rule for a name, asked here because a declared database reaches
// no server that could refuse it — and would otherwise be refused at its first collection, in a
// dialog that is not asking about the database.
func checkDatabaseName(name string) error {
	if len(name) > maxDatabaseName || strings.ContainsAny(name, "/\\. \"$*<>:|?\x00") {
		return domain.StatementError{
			Code: "InvalidNamespace",
			Message: "A MongoDB database name is at most 63 bytes and holds no space " +
				`and none of / \ . " $ * < > : | ?`,
		}
	}
	return nil
}
