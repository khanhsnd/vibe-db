package app

import (
	"errors"
	"fmt"
	"log"
	"os"
	"runtime"
	"sync"
	"time"

	"github.com/khanhsnd/vibe-db/internal/update"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const updateTimeout = 30 * time.Second

// installTimeout bounds asking for the release *and* downloading its package, which on a slow line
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

// UpdateAPI is deliberately small: releases live on GitHub, and how this copy is replaced by one —
// the installer, the portable exe, or its reader — is the update.Installation's.
type UpdateAPI struct {
	apiContext
	service      *update.Service
	version      string
	executable   string
	installation update.Installation

	// staged is the package waiting for a restart, and mu is held across a download so that a
	// second press waits for the first rather than fetching the same file again.
	mu     sync.Mutex
	staged *update.Download
	// relaunch opens the version that has replaced this one, once the app has let go of everything.
	relaunch func() error
}

func NewUpdateAPI(version string) *UpdateAPI {
	if version == "" {
		version = "dev"
	}
	// Without a path there is no telling which copy to replace, which update.Current answers as a
	// portable one that then fails to be moved.
	executable, _ := os.Executable()
	return &UpdateAPI{
		apiContext:   newAPIContext(),
		service:      update.New(),
		version:      version,
		executable:   executable,
		installation: update.Current(executable),
	}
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
	release, err := a.service.Latest(ctx, a.installation)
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

// DownloadUpdate fetches the package this copy is replaced from, verifies its SHA-256 and keeps it for
// InstallUpdate. One already waiting is kept, so asking twice is free.
func (a *UpdateAPI) DownloadUpdate() error {
	if !a.installation.Automatic() {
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
	release, err := a.service.Latest(ctx, a.installation)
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
	download, err := a.service.Download(ctx, release)
	if err != nil {
		return updateFailure("download update", err)
	}
	a.staged = &download
	return nil
}

// InstallUpdate replaces this copy with the downloaded one and then closes this process. The installer
// opens the new version itself; a portable copy is opened by finish. A failure — an elevation prompt
// declined, a folder that cannot be written — leaves the app open and the download still waiting.
func (a *UpdateAPI) InstallUpdate() error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.staged == nil {
		return updateFailure("install update", errors.New("no update has been downloaded"))
	}
	if err := a.staged.Verify(); err != nil {
		return updateFailure("install update", err)
	}
	relaunch, err := a.installation.Apply(*a.staged)
	if err != nil {
		return updateFailure("install update", err)
	}
	// The installer is running from this file now, so closing must not remove it.
	a.staged = nil
	a.relaunch = relaunch
	wailsruntime.Quit(a.ctx)
	return nil
}

// start removes the replaced exe, which an update could not delete while it was running.
func (a *UpdateAPI) start() {
	if a.version != "dev" && a.installation.Automatic() {
		go update.CleanUp(a.executable)
	}
}

// finish opens the version that replaced this one. It runs last of all, so that two copies never fire
// the same scheduled job or write the same file at once.
func (a *UpdateAPI) finish() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.relaunch == nil {
		return
	}
	// There is no window left to say so in, and the old version has been put back and opened.
	if err := a.relaunch(); err != nil {
		log.Printf("vibe-db: open the updated version: %v", err)
	}
}

// close throws away an update that was downloaded and never installed. A download still going holds the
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

func updateFailure(action string, err error) error {
	return wireError{
		Code:    CodeUpdateFailed,
		Message: "Could not " + action + ". Try again shortly.",
		Detail:  fmt.Sprintf("%v", err),
	}
}
