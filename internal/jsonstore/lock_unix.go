//go:build !windows

package jsonstore

import (
	"os"

	"golang.org/x/sys/unix"
)

// lockFile holds an exclusive lock on the file at path, creating it, until the answer is called.
// The lock is advisory and held by the *process*: it is what keeps `vibe-db mcp` and the window from
// each reading the same document and writing the other's change away.
func lockFile(path string) (func(), error) {
	file, err := os.OpenFile(path, os.O_RDWR|os.O_CREATE, fileMode)
	if err != nil {
		return nil, err
	}
	// A file system that keeps no locks still keeps the document: the lock is then the in-process
	// one alone, which is what there was before.
	_ = unix.Flock(int(file.Fd()), unix.LOCK_EX)
	return func() {
		_ = unix.Flock(int(file.Fd()), unix.LOCK_UN)
		file.Close()
	}, nil
}
