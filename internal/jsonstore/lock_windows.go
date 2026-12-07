//go:build windows

package jsonstore

import (
	"os"

	"golang.org/x/sys/windows"
)

// lockFile holds an exclusive lock on the file at path, creating it, until the answer is called.
// It is what keeps `vibe-db mcp` and the window from each reading the same document and writing the
// other's change away.
func lockFile(path string) (func(), error) {
	file, err := os.OpenFile(path, os.O_RDWR|os.O_CREATE, fileMode)
	if err != nil {
		return nil, err
	}
	handle := windows.Handle(file.Fd())
	whole := new(windows.Overlapped)
	// A file system that keeps no locks still keeps the document: the lock is then the in-process
	// one alone, which is what there was before.
	_ = windows.LockFileEx(handle, windows.LOCKFILE_EXCLUSIVE_LOCK, 0, 1, 0, whole)
	return func() {
		_ = windows.UnlockFileEx(handle, 0, 1, 0, whole)
		file.Close()
	}, nil
}
