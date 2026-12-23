package update

import (
	"context"
	"crypto/sha256"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestDiffers(t *testing.T) {
	tests := []struct {
		current string
		latest  string
		want    bool
	}{
		{current: "1.0.0", latest: "1.0.1", want: true},
		{current: "1.2.0", latest: "1.1.9", want: true},
		{current: "1.2.0", latest: "1.2.0", want: false},
		{current: "1.2.0", latest: "2.0.0", want: true},
		{current: "1.0.8", latest: "0.1.8", want: true},
	}
	for _, test := range tests {
		got, err := Differs(test.current, test.latest)
		if err != nil {
			t.Fatalf("Differs(%q, %q): %v", test.current, test.latest, err)
		}
		if got != test.want {
			t.Errorf("Differs(%q, %q) = %t, want %t", test.current, test.latest, got, test.want)
		}
	}
}

func TestDiffersRejectsDevelopmentAndInvalidVersions(t *testing.T) {
	if _, err := Differs("dev", "1.0.0"); err != ErrDevelopmentBuild {
		t.Fatalf("development build error = %v", err)
	}
	if _, err := Differs("one", "1.0.0"); err == nil {
		t.Fatal("invalid current version was accepted")
	}
}

// site stands in for github.com: the latest page redirects to the page of its tag, and the assets
// hang off that tag. Anything else is a 404, so a request to an API would fail the test.
func site(t *testing.T, tag string, files map[string]string) *Service {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("/releases/latest", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/releases/tag/"+tag, http.StatusFound)
	})
	mux.HandleFunc("/releases/tag/"+tag, func(http.ResponseWriter, *http.Request) {})
	for name, body := range files {
		mux.HandleFunc("/releases/download/"+tag+"/"+name, func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(body))
		})
	}
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	service := New()
	service.latestURL = server.URL + "/releases/latest"
	return service
}

func TestLatestReadsTheTagTheReleasePageRedirectsTo(t *testing.T) {
	service := site(t, "v1.12.0", nil)
	release, err := service.Latest(context.Background(), Windows)
	if err != nil {
		t.Fatal(err)
	}
	base := strings.TrimSuffix(service.latestURL, "/latest")
	want := Release{
		Version:    "1.12.0",
		ReleaseURL: base + "/tag/v1.12.0",
		Installer: Asset{
			Name: "vibe-db-1.12.0-windows-x64-setup.exe",
			URL:  base + "/download/v1.12.0/vibe-db-1.12.0-windows-x64-setup.exe",
		},
		Checksums: Asset{Name: "checksums.txt", URL: base + "/download/v1.12.0/checksums.txt"},
	}
	if release != want {
		t.Errorf("Latest = %+v, want %+v", release, want)
	}
}

func TestLatestRefusesAnAnswerThatNamesNoRelease(t *testing.T) {
	if _, err := site(t, "nightly", nil).Latest(context.Background(), Linux); err == nil {
		t.Error("a tag that is not a version was accepted")
	}

	// A company's sign-in or block page answers 200 without ever redirecting to a tag.
	page := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	defer page.Close()
	service := New()
	service.latestURL = page.URL + "/releases/latest"
	if _, err := service.Latest(context.Background(), Linux); err == nil {
		t.Error("a page that is not a release was accepted")
	}
}

func TestLatestReportsTheStatusOfARefusal(t *testing.T) {
	refusal := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusForbidden)
	}))
	defer refusal.Close()
	service := New()
	service.latestURL = refusal.URL
	if _, err := service.Latest(context.Background(), Windows); err == nil || !strings.Contains(err.Error(), "403") {
		t.Errorf("error = %v, want the 403", err)
	}
}

func TestDownloadWindowsInstallerVerifiesTheChecksum(t *testing.T) {
	const name, body = "vibe-db-1.12.0-windows-x64-setup.exe", "installer"
	sum := fmt.Sprintf("%x", sha256.Sum256([]byte(body)))
	for _, test := range []struct {
		checksum string
		ok       bool
	}{{sum, true}, {strings.Repeat("0", 64), false}} {
		service := site(t, "v1.12.0", map[string]string{
			name: body, "checksums.txt": test.checksum + "  " + name + "\n",
		})
		release, err := service.Latest(context.Background(), Windows)
		if err != nil {
			t.Fatal(err)
		}
		installer, err := service.DownloadWindowsInstaller(context.Background(), release)
		if (err == nil) != test.ok {
			t.Errorf("checksum %s: err = %v, want ok = %t", test.checksum, err, test.ok)
		}
		if err != nil {
			continue
		}
		defer os.Remove(installer.Path)
		if err := installer.Verify(); err != nil {
			t.Errorf("an untouched installer was refused: %v", err)
		}
		if err := os.WriteFile(installer.Path, []byte("something else"), 0o600); err != nil {
			t.Fatal(err)
		}
		if installer.Verify() == nil {
			t.Error("an installer changed after its download was accepted")
		}
	}
}
