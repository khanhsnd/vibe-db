package update

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
)

// Installation is how one packaging of the app is replaced by a newer release.
type Installation interface {
	// Asset is the file this packaging is published as.
	Asset(version string) string
	// Automatic says whether Apply can do the replacing.
	Automatic() bool
	// Apply replaces the copy that is running, which has to close afterwards. The function it answers
	// is called once everything the app holds has been let go, and opens the new version; it is nil
	// where something else already does that.
	Apply(download Download) (relaunch func() error, err error)
}

// Current answers how the copy at executable was packaged. The installer leaves its uninstaller
// beside the app and the portable ZIP holds the very same exe alone, so that is what tells them apart.
func Current(executable string) Installation {
	switch runtime.GOOS {
	case "windows":
		return windowsInstallation(executable)
	case "darwin":
		return manual{suffix: "-macos-universal.zip"}
	default:
		return manual{suffix: "-linux-x64.tar.gz"}
	}
}

func windowsInstallation(executable string) Installation {
	directory := filepath.Dir(executable)
	if _, err := os.Stat(filepath.Join(directory, "uninstall.exe")); err == nil {
		return setupInstaller{directory: directory, launch: launchElevated}
	}
	return newPortableExe(executable)
}

// manual is a copy only its owner can replace: a macOS bundle and a Linux archive were put wherever
// their reader chose.
type manual struct{ suffix string }

func (m manual) Asset(version string) string { return "vibe-db-" + version + m.suffix }
func (manual) Automatic() bool               { return false }
func (manual) Apply(Download) (func() error, error) {
	return nil, errors.New("automatic installation is available on Windows only")
}

// setupInstaller is a copy the NSIS installer made, and the next installer replaces.
type setupInstaller struct {
	directory string
	launch    func(path, arguments string) error
}

func (setupInstaller) Asset(version string) string {
	return "vibe-db-" + version + "-windows-x64-setup.exe"
}

func (setupInstaller) Automatic() bool { return true }

// Apply starts the installer, which waits for this process to close and opens the new version
// itself: no wizard, the same directory, and the app again at the end. NSIS wants /D last and without
// quotes, whatever spaces the directory holds.
func (s setupInstaller) Apply(download Download) (func() error, error) {
	return nil, s.launch(download.Path, "/S /RESTART /D="+s.directory)
}
