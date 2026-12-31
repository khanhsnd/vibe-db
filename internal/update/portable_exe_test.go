package update

import (
	"archive/zip"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

// waitEnv turns this test binary into a program that runs until its stdin closes.
const waitEnv = "VIBE_UPDATE_TEST_WAIT"

func TestMain(m *testing.M) {
	if os.Getenv(waitEnv) != "" {
		_, _ = os.Stdout.Write([]byte("r"))
		_, _ = io.Copy(io.Discard, os.Stdin)
		return
	}
	os.Exit(m.Run())
}

func archive(t *testing.T, name string) Download {
	t.Helper()
	path := filepath.Join(t.TempDir(), "release.zip")
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	writer := zip.NewWriter(file)
	entry, err := writer.Create(name)
	if err != nil {
		t.Fatal(err)
	}
	_, err = entry.Write([]byte("new"))
	if err := errors.Join(err, writer.Close(), file.Close()); err != nil {
		t.Fatal(err)
	}
	return Download{Path: path}
}

// published is where the release workflow puts the exe inside the ZIP.
const published = "vibe-db-1.2.3-windows-x64-portable/vibe-db.exe"

func write(t *testing.T, path, body string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(body), 0o755); err != nil {
		t.Fatal(err)
	}
}

func holds(t *testing.T, path, want string) {
	t.Helper()
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != want {
		t.Errorf("%s holds %d bytes, want %q", filepath.Base(path), len(got), want)
	}
}

func gone(t *testing.T, path string) {
	t.Helper()
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("%s was left behind (%v)", filepath.Base(path), err)
	}
}

func TestAPortableUpdateTakesTheExesOwnName(t *testing.T) {
	target := filepath.Join(t.TempDir(), "my db [work].exe")
	write(t, target, "old")
	var started []string
	portable := portableExe{executable: target, start: func(p string) error { started = append(started, p); return nil }}

	download := archive(t, published)
	relaunch, err := portable.Apply(download)
	if err != nil {
		t.Fatal(err)
	}
	holds(t, target, "new")
	holds(t, target+stale, "old")
	gone(t, download.Path)
	if len(started) != 0 {
		t.Error("the new version was opened before the app had closed")
	}

	if err := relaunch(); err != nil {
		t.Fatal(err)
	}
	if len(started) != 1 || started[0] != target {
		t.Errorf("started %q, want the new exe once", started)
	}

	keep := target + ".older notes.txt"
	write(t, keep, "the reader's")
	CleanUp(target)
	gone(t, target+stale)
	holds(t, keep, "the reader's")
}

func TestANewVersionThatWillNotStartIsPutBack(t *testing.T) {
	target := filepath.Join(t.TempDir(), "vibe-db.exe")
	write(t, target, "old")
	var ran []string
	portable := portableExe{executable: target, start: func(path string) error {
		body, _ := os.ReadFile(path)
		ran = append(ran, string(body))
		if string(body) == "new" {
			return errors.New("blocked")
		}
		return nil
	}}

	relaunch, err := portable.Apply(archive(t, published))
	if err != nil {
		t.Fatal(err)
	}
	if relaunch() == nil {
		t.Error("the refusal was not reported")
	}
	if len(ran) != 2 || ran[1] != "old" {
		t.Errorf("ran %q, want the old version opened after the new one", ran)
	}
	holds(t, target, "old")
	gone(t, target+stale)
	gone(t, target+incoming)
}

func TestAnUpdateThatCannotBeUnpackedChangesNothing(t *testing.T) {
	target := filepath.Join(t.TempDir(), "vibe-db.exe")
	write(t, target, "old")
	download := archive(t, "readme.txt")

	if _, err := newPortableExe(target).Apply(download); err == nil {
		t.Fatal("an archive without the exe was accepted")
	}
	holds(t, target, "old")
	gone(t, target+stale)
	gone(t, target+incoming)
	if _, err := os.Stat(download.Path); err != nil {
		t.Errorf("the download is needed for another try: %v", err)
	}
}

// What the swap rests on is Windows letting a program that is running be renamed, so this one is.
// CI runs it there.
func TestAPortableUpdateReplacesAProgramThatIsRunning(t *testing.T) {
	target := filepath.Join(t.TempDir(), "vibe-db.exe")
	self, err := os.ReadFile(os.Args[0])
	if err != nil {
		t.Fatal(err)
	}
	write(t, target, string(self))
	stop := run(t, target)

	if _, err := newPortableExe(target).Apply(archive(t, published)); err != nil {
		t.Fatal(err)
	}
	holds(t, target, "new")

	// The first copy is still running from .old, as a `vibe-db mcp` would be: a second update has to
	// get past it.
	if _, err := newPortableExe(target).Apply(archive(t, published)); err != nil {
		t.Fatalf("a second update while the first copy is still running: %v", err)
	}
	holds(t, target, "new")

	stop()
	CleanUp(target)
	gone(t, target+stale)
	gone(t, target+stale+"1")
}

// run starts a program and answers once it is running.
func run(t *testing.T, path string) (stop func()) {
	t.Helper()
	command := exec.Command(path)
	command.Env = append(os.Environ(), waitEnv+"=1")
	stdin, err := command.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	stdout, err := command.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := command.Start(); err != nil {
		t.Fatal(err)
	}
	stop = func() { _ = stdin.Close(); _ = command.Wait() }
	t.Cleanup(stop)
	if _, err := io.ReadFull(stdout, make([]byte, 1)); err != nil {
		t.Fatal(err)
	}
	return stop
}
