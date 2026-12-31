package update

import (
	"archive/zip"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	packagedExe = "vibe-db.exe"
	incoming    = ".new"
	stale       = ".old"
)

// portableExe swaps the running exe for the one inside the release ZIP. Windows refuses to overwrite
// a running program and does let it be renamed, so the old one is moved aside, the new one takes its
// name — whatever its reader has called it — and CleanUp deletes the old one at a later start.
type portableExe struct {
	executable string
	start      func(path string) error
}

func newPortableExe(executable string) portableExe {
	return portableExe{
		executable: executable,
		start:      func(path string) error { return exec.Command(path).Start() },
	}
}

func (portableExe) Asset(version string) string {
	return "vibe-db-" + version + "-windows-x64-portable.zip"
}

func (portableExe) Automatic() bool { return true }

// Apply puts the new exe in the old one's place, or leaves the old one exactly where it was.
func (p portableExe) Apply(download Download) (func() error, error) {
	next := p.executable + incoming
	if err := unpack(download.Path, next); err != nil {
		_ = os.Remove(next)
		return nil, fmt.Errorf("unpack the new version beside %s (is the folder writable?): %w", p.executable, err)
	}
	aside, err := p.moveAside()
	if err != nil {
		_ = os.Remove(next)
		return nil, fmt.Errorf("move the running %s aside: %w", p.executable, err)
	}
	if err := os.Rename(next, p.executable); err != nil {
		err = errors.Join(err, os.Rename(aside, p.executable))
		_ = os.Remove(next)
		return nil, fmt.Errorf("put the new version in place: %w", err)
	}
	_ = os.Remove(download.Path)
	return func() error { return p.relaunch(aside) }, nil
}

// moveAside renames the running exe. An earlier one can still be in use — a `vibe-db mcp` an agent
// started before the last update — so a name that cannot be freed is passed over for the next.
func (p portableExe) moveAside() (string, error) {
	const names = 10
	var err error
	for attempt := range names {
		aside := p.executable + stale
		if attempt > 0 {
			aside += strconv.Itoa(attempt)
		}
		if removeErr := os.Remove(aside); removeErr != nil && !errors.Is(removeErr, os.ErrNotExist) {
			err = removeErr
			continue
		}
		return aside, os.Rename(p.executable, aside)
	}
	return "", err
}

// relaunch opens the new version, and where it will not start puts the one that is known to work back
// and opens that instead.
func (p portableExe) relaunch(aside string) error {
	err := p.start(p.executable)
	if err == nil {
		return nil
	}
	refused := p.executable + incoming
	if restoreErr := errors.Join(os.Rename(p.executable, refused), os.Rename(aside, p.executable)); restoreErr != nil {
		return errors.Join(err, restoreErr)
	}
	_ = os.Remove(refused)
	return errors.Join(err, p.start(p.executable))
}

// unpack writes the exe the archive holds, in whichever folder of it, to a file.
func unpack(archive, to string) error {
	reader, err := zip.OpenReader(archive)
	if err != nil {
		return err
	}
	defer reader.Close()

	for _, file := range reader.File {
		if strings.EqualFold(path.Base(strings.ReplaceAll(file.Name, `\`, "/")), packagedExe) {
			return extract(file, to)
		}
	}
	return fmt.Errorf("the archive holds no %s", packagedExe)
}

func extract(file *zip.File, to string) error {
	from, err := file.Open()
	if err != nil {
		return err
	}
	defer from.Close()

	out, err := os.OpenFile(to, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, from)
	return errors.Join(err, out.Close())
}

// CleanUp removes what a portable update left beside executable. The process that was replaced may
// still be closing, so it is asked for a few times; a copy still in use is left for a later start.
func CleanUp(executable string) {
	const attempts = 10
	for attempt := range attempts {
		if attempt > 0 {
			time.Sleep(500 * time.Millisecond)
		}
		if removeStale(executable) {
			return
		}
	}
}

// removeStale answers whether nothing is left.
func removeStale(executable string) bool {
	directory, name := filepath.Split(executable)
	entries, err := os.ReadDir(filepath.Clean(directory))
	if err != nil {
		return true
	}
	clean := true
	for _, entry := range entries {
		suffix, ok := strings.CutPrefix(entry.Name(), name+stale)
		if !ok || strings.Trim(suffix, "0123456789") != "" {
			continue
		}
		if os.Remove(filepath.Join(directory, entry.Name())) != nil {
			clean = false
		}
	}
	return clean
}
