package app

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"time"

	"github.com/khanhsnd/vibe-db/internal/update"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const updateTimeout = 30 * time.Second

// installTimeout bounds asking for the release *and* downloading its installer, which on a slow line
// is minutes rather than the seconds a check takes.
const installTimeout = 15 * time.Minute

// UpdateInfo is the one public release's relationship to this copy of the app. The browser does
// not decide whether a tag is the one to be on: it only draws the answer, so a future frontend has
// the same update rule as this one.
type UpdateInfo struct {
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	Available      bool   `json:"available"`
	Platform       string `json:"platform"`
	ReleaseURL     string `json:"releaseUrl"`
	Command        string `json:"command"`
	Development    bool   `json:"development"`
}

// UpdateAPI is deliberately small: releases live on GitHub, Windows installs the downloaded NSIS
// package, macOS remains managed by Homebrew or a manually replaced app bundle, and Linux is an
// archive the reader unpacks over their own copy.
type UpdateAPI struct {
	apiContext
	service *update.Service
	version string

	// staged is the installer waiting for a restart, and mu is held across a download so that a
	// second press waits for the first rather than fetching the same file again.
	mu     sync.Mutex
	staged *update.Installer
}

func NewUpdateAPI(version string) *UpdateAPI {
	if version == "" {
		version = "dev"
	}
	return &UpdateAPI{apiContext: newAPIContext(), service: update.New(), version: version}
}

// Check answers the published release for this operating system, which is an update whenever its
// version is not the one running. Development builds do not query the network: a local tree must
// never offer to replace itself with a published build.
func (a *UpdateAPI) Check() (UpdateInfo, error) {
	info := UpdateInfo{CurrentVersion: a.version, Platform: runtime.GOOS}
	if a.version == "dev" {
		info.Development = true
		return info, nil
	}

	ctx, cancel := a.withTimeout(updateTimeout)
	defer cancel()
	release, err := a.service.Latest(ctx, updatePlatform())
	if err != nil {
		return UpdateInfo{}, updateFailure("check for updates", err)
	}
	available, err := update.Differs(a.version, release.Version)
	if err != nil {
		return UpdateInfo{}, updateFailure("compare release versions", err)
	}
	info.LatestVersion = release.Version
	info.Available = available
	info.ReleaseURL = release.ReleaseURL
	if runtime.GOOS == "darwin" && available {
		info.Command = "brew upgrade --cask vibe-db"
	}
	return info, nil
}

// DownloadUpdate fetches the published Windows installer, verifies its SHA-256 and keeps it for
// InstallUpdate. One already waiting is kept, so asking twice is free.
func (a *UpdateAPI) DownloadUpdate() error {
	if runtime.GOOS != "windows" {
		return updateFailure("download update", errors.New("automatic installation is available on Windows only"))
	}
	if a.version == "dev" {
		return updateFailure("download update", update.ErrDevelopmentBuild)
	}

	a.mu.Lock()
	defer a.mu.Unlock()
	if a.staged != nil {
		if a.staged.Verify() == nil {
			return nil
		}
		a.dropStaged()
	}

	ctx, cancel := a.withTimeout(installTimeout)
	defer cancel()
	release, err := a.service.Latest(ctx, update.Windows)
	if err != nil {
		return updateFailure("download update", err)
	}
	available, err := update.Differs(a.version, release.Version)
	if err != nil {
		return updateFailure("compare release versions", err)
	}
	if !available {
		return updateFailure("download update", errors.New("this is already the published version"))
	}
	installer, err := a.service.DownloadWindowsInstaller(ctx, release)
	if err != nil {
		return updateFailure("download update", err)
	}
	a.staged = &installer
	return nil
}

// InstallUpdate starts the downloaded installer through the shell's elevation prompt and then closes
// this process. NSIS owns the replacement of the running executable and opens the new one, and the
// app stays open, with the installer still waiting, if the prompt is declined.
func (a *UpdateAPI) InstallUpdate() error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.staged == nil {
		return updateFailure("install update", errors.New("no update has been downloaded"))
	}
	if err := a.staged.Verify(); err != nil {
		return updateFailure("install update", err)
	}
	executable, err := os.Executable()
	if err != nil {
		return updateFailure("install update", err)
	}
	if err := startInstaller(a.staged.Path, installerArguments(executable)); err != nil {
		return updateFailure("start installer", err)
	}
	// The installer is running from this file now, so closing must not remove it.
	a.staged = nil
	wailsruntime.Quit(a.ctx)
	return nil
}

// close throws away an installer that was downloaded and never run. A download still going holds the
// lock and is not waited for: its context is already cancelled and it removes its own file.
func (a *UpdateAPI) close() {
	if a.mu.TryLock() {
		defer a.mu.Unlock()
		a.dropStaged()
	}
}

func (a *UpdateAPI) dropStaged() {
	if a.staged != nil {
		_ = os.Remove(a.staged.Path)
		a.staged = nil
	}
}

// installerArguments asks for an update of the copy that is running: no wizard, the same directory,
// and the app opened again at the end. The portable build has no uninstaller beside it and was never
// installed, so it gets the wizard rather than having its folder turned into an installation.
//
// NSIS wants /D last and without quotes, whatever spaces the directory holds.
func installerArguments(executable string) string {
	directory := filepath.Dir(executable)
	if _, err := os.Stat(filepath.Join(directory, "uninstall.exe")); err != nil {
		return ""
	}
	return "/S /RESTART /D=" + directory
}

// OpenRelease opens the public release page for a direct macOS or Linux download. It intentionally
// does not install anything: Homebrew owns the app when that is how it was installed, and a Linux
// archive was unpacked wherever its reader chose.
func (a *UpdateAPI) OpenRelease() error {
	info, err := a.Check()
	if err != nil {
		return err
	}
	if info.ReleaseURL == "" {
		return updateFailure("open release page", errors.New("no release page is available"))
	}
	wailsruntime.BrowserOpenURL(a.ctx, info.ReleaseURL)
	return nil
}

func updatePlatform() update.Platform {
	switch runtime.GOOS {
	case "windows":
		return update.Windows
	case "linux":
		return update.Linux
	default:
		return update.MacOS
	}
}

func updateFailure(action string, err error) error {
	return wireError{
		Code:    CodeUpdateFailed,
		Message: "Could not " + action + ". Try again shortly.",
		Detail:  fmt.Sprintf("%v", err),
	}
}
