package prefs

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestSetKeepsValuesBetweenOpens(t *testing.T) {
	path := filepath.Join(t.TempDir(), "preferences.json")

	empty, err := New(path).All()
	if err != nil || len(empty) != 0 {
		t.Fatalf("a missing file should read as no values, got %v, %v", empty, err)
	}

	if err := New(path).Set(map[string]string{"theme": "light", "split": "[1,2]"}, nil); err != nil {
		t.Fatal(err)
	}
	if err := New(path).Set(map[string]string{"theme": "dark"}, []string{"split"}); err != nil {
		t.Fatal(err)
	}

	got, err := New(path).All()
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got["theme"] != "dark" {
		t.Errorf("got %v, want only theme=dark", got)
	}

	if runtime.GOOS != "windows" {
		info, err := os.Stat(path)
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != 0o600 {
			t.Errorf("file mode %v, want 0600", info.Mode().Perm())
		}
	}
}
