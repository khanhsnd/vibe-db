package app

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/khanhsnd/vibe-db/internal/update"
)

func TestInstallUpdateRefusesWithNothingDownloaded(t *testing.T) {
	if err := NewUpdateAPI("1.0.0").InstallUpdate(); err == nil {
		t.Error("an install with no download was accepted")
	}
}

func TestClosingRemovesAnUpdateThatWasNeverInstalled(t *testing.T) {
	path := filepath.Join(t.TempDir(), "update.zip")
	if err := os.WriteFile(path, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	api := NewUpdateAPI("1.0.0")
	api.staged = &update.Download{Path: path}
	api.close()
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("the download was left behind: %v", err)
	}
}

func TestTheNewVersionIsOpenedOnceAndOnlyAfterAnInstall(t *testing.T) {
	api := NewUpdateAPI("1.0.0")
	api.finish()

	opened := 0
	api.relaunch = func() error { opened++; return nil }
	api.finish()
	if opened != 1 {
		t.Errorf("opened %d times, want once", opened)
	}
}
