package app

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/khanhsnd/vibe-db/internal/update"
)

func TestInstallerArgumentsUpdateAnInstalledCopyInPlace(t *testing.T) {
	directory := filepath.Join(t.TempDir(), "Vibe DB")
	if err := os.Mkdir(directory, 0o700); err != nil {
		t.Fatal(err)
	}
	executable := filepath.Join(directory, "vibe-db.exe")

	if got := installerArguments(executable); got != "" {
		t.Errorf("a portable copy got %q, want the wizard", got)
	}
	if err := os.WriteFile(filepath.Join(directory, "uninstall.exe"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if got, want := installerArguments(executable), "/S /RESTART /D="+directory; got != want {
		t.Errorf("arguments = %q, want %q", got, want)
	}
}

func TestInstallUpdateRefusesWithNothingDownloaded(t *testing.T) {
	if err := NewUpdateAPI("1.0.0").InstallUpdate(); err == nil {
		t.Error("an install with no installer was accepted")
	}
}

func TestClosingRemovesAnInstallerThatNeverRan(t *testing.T) {
	path := filepath.Join(t.TempDir(), "setup.exe")
	if err := os.WriteFile(path, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	api := NewUpdateAPI("1.0.0")
	api.staged = &update.Installer{Path: path}
	api.close()
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("the installer was left behind: %v", err)
	}
}
