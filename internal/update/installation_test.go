package update

import (
	"os"
	"path/filepath"
	"testing"
)

func TestAWindowsCopyIsReplacedTheWayItWasPackaged(t *testing.T) {
	directory := filepath.Join(t.TempDir(), "Vibe DB")
	if err := os.Mkdir(directory, 0o700); err != nil {
		t.Fatal(err)
	}
	executable := filepath.Join(directory, "vibe-db.exe")

	if got, want := windowsInstallation(executable).Asset("1.2.3"), "vibe-db-1.2.3-windows-x64-portable.zip"; got != want {
		t.Errorf("a copy on its own is replaced from %q, want %q", got, want)
	}

	if err := os.WriteFile(filepath.Join(directory, "uninstall.exe"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	installed, ok := windowsInstallation(executable).(setupInstaller)
	if !ok {
		t.Fatal("a copy with an uninstaller beside it is not replaced by the installer")
	}
	if got, want := installed.Asset("1.2.3"), "vibe-db-1.2.3-windows-x64-setup.exe"; got != want {
		t.Errorf("an installed copy is replaced from %q, want %q", got, want)
	}

	var path, arguments string
	installed.launch = func(p, a string) error { path, arguments = p, a; return nil }
	relaunch, err := installed.Apply(Download{Path: "setup.exe"})
	if err != nil || relaunch != nil {
		t.Errorf("Apply = %t, %v; the installer opens the app itself", relaunch != nil, err)
	}
	if want := "/S /RESTART /D=" + directory; path != "setup.exe" || arguments != want {
		t.Errorf("ran %q with %q, want %q", path, arguments, want)
	}
}
