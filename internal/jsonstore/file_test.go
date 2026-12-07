package jsonstore

import (
	"path/filepath"
	"sync"
	"testing"
)

// TestTwoWritersLoseNothing is the window and `vibe-db mcp` writing one history: two Files on one
// path share no in-process lock, exactly as two processes do not, and every change of both has to
// survive.
func TestTwoWritersLoseNothing(t *testing.T) {
	path := filepath.Join(t.TempDir(), "history.json")
	writers := []*File[[]int]{New[[]int](path), New[[]int](path)}

	const each = 50
	var done sync.WaitGroup
	for n, writer := range writers {
		done.Add(1)
		go func() {
			defer done.Done()
			for i := 0; i < each; i++ {
				if err := writer.Update(func(doc *[]int) error {
					*doc = append(*doc, n)
					return nil
				}); err != nil {
					t.Error(err)
					return
				}
			}
		}()
	}
	done.Wait()

	got, err := writers[0].Read()
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != each*len(writers) {
		t.Errorf("entries kept = %d, want %d — one writer wrote the other's away", len(got), each*len(writers))
	}
}
