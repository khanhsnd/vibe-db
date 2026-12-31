// Package update finds the latest public release and replaces this copy of the app with it.
package update

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// LatestURL is the release *page*, which redirects to the page of the latest tag. It is deliberately
// not api.github.com: the API allows an anonymous caller 60 requests an hour for each address, and
// everyone in an office behind one address shares them.
const LatestURL = "https://github.com/khanhsnd/vibe-db/releases/latest"

var ErrDevelopmentBuild = errors.New("development builds do not update")

type Release struct {
	Version    string
	ReleaseURL string
	Package    Asset
	Checksums  Asset
}

type Asset struct {
	Name string
	URL  string
}

// Download is a downloaded package and the checksum it was published with.
type Download struct {
	Path     string
	checksum string
}

// Verify reads the file again and answers whether it is still the one that was published. A download
// waits in a directory any program of the reader's can write to, and an installer is then run as
// administrator, so what was true when it was downloaded is not enough.
func (d Download) Verify() error {
	file, err := os.Open(d.Path)
	if err != nil {
		return fmt.Errorf("open update: %w", err)
	}
	defer file.Close()
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return fmt.Errorf("read update: %w", err)
	}
	if !strings.EqualFold(hex.EncodeToString(hash.Sum(nil)), d.checksum) {
		return errors.New("the downloaded update is not the published one")
	}
	return nil
}

type Service struct {
	client    *http.Client
	latestURL string
}

func New() *Service {
	return &Service{
		// No Timeout on the client: that would bound the whole body, and a package on a slow
		// line takes minutes. The caller's context bounds a request end to end; what is bounded here
		// is how long a server may take to start answering.
		client: &http.Client{Transport: &http.Transport{
			Proxy:                 http.ProxyFromEnvironment,
			TLSHandshakeTimeout:   15 * time.Second,
			ResponseHeaderTimeout: 30 * time.Second,
		}},
		latestURL: LatestURL,
	}
}

// Latest answers the release the latest page redirects to. The tag is the last part of where that
// ends, and an asset's address is spelled from it, so no list of assets is read: one that was not
// published is found out when it is downloaded.
func (s *Service) Latest(ctx context.Context, installation Installation) (Release, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodHead, s.latestURL, nil)
	if err != nil {
		return Release{}, err
	}
	response, err := s.do(request)
	if err != nil {
		return Release{}, fmt.Errorf("read latest release: %w", err)
	}
	defer response.Body.Close()

	page := response.Request.URL.String()
	releases, tag, ok := strings.Cut(page, "/releases/tag/")
	if !ok {
		return Release{}, fmt.Errorf("read latest release: %s is not a release", page)
	}
	version := strings.TrimPrefix(tag, "v")
	if !validVersion(version) {
		return Release{}, fmt.Errorf("latest release has invalid version %q", tag)
	}

	asset := func(name string) Asset {
		return Asset{Name: name, URL: releases + "/releases/download/" + tag + "/" + name}
	}
	return Release{
		Version:    version,
		ReleaseURL: page,
		Package:    asset(installation.Asset(version)),
		Checksums:  asset("checksums.txt"),
	}, nil
}

// Download fetches a release's package and answers it only when it is the one checksums.txt names.
func (s *Service) Download(ctx context.Context, release Release) (Download, error) {
	checksum, err := s.checksum(ctx, release.Checksums, release.Package.Name)
	if err != nil {
		return Download{}, err
	}

	response, err := s.get(ctx, release.Package.URL)
	if err != nil {
		return Download{}, fmt.Errorf("download update: %w", err)
	}
	defer response.Body.Close()

	file, err := os.CreateTemp("", "vibe-db-*"+filepath.Ext(release.Package.Name))
	if err != nil {
		return Download{}, fmt.Errorf("create update file: %w", err)
	}
	path := file.Name()
	keep := false
	defer func() {
		if !keep {
			_ = os.Remove(path)
		}
	}()

	hash := sha256.New()
	if _, err = io.Copy(io.MultiWriter(file, hash), response.Body); err != nil {
		_ = file.Close()
		return Download{}, fmt.Errorf("save update: %w", err)
	}
	if err = file.Close(); err != nil {
		return Download{}, fmt.Errorf("close update: %w", err)
	}
	if actual := hex.EncodeToString(hash.Sum(nil)); !strings.EqualFold(actual, checksum) {
		return Download{}, errors.New("update checksum does not match the published release")
	}
	keep = true
	return Download{Path: path, checksum: checksum}, nil
}

func (s *Service) checksum(ctx context.Context, asset Asset, name string) (string, error) {
	response, err := s.get(ctx, asset.URL)
	if err != nil {
		return "", fmt.Errorf("download checksums: %w", err)
	}
	defer response.Body.Close()

	contents, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return "", fmt.Errorf("read checksums: %w", err)
	}
	for _, line := range strings.Split(string(contents), "\n") {
		fields := strings.Fields(line)
		if len(fields) == 2 && strings.TrimPrefix(fields[1], "*") == name && len(fields[0]) == sha256.Size*2 {
			return fields[0], nil
		}
	}
	return "", fmt.Errorf("checksums.txt does not include %s", name)
}

func (s *Service) get(ctx context.Context, url string) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	return s.do(request)
}

// do sends a request and answers anything but a 200 as an error naming the status.
func (s *Service) do(request *http.Request) (*http.Response, error) {
	response, err := s.client.Do(request)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusOK {
		response.Body.Close()
		return nil, fmt.Errorf("%s", response.Status)
	}
	return response, nil
}

// Differs answers whether the published release is a different version from the one running, which
// is the whole of what makes it an update. It deliberately does not ask whether the published one is
// *higher*: the release channel decides which version this app is meant to be on, so a version line
// corrected downwards reaches its readers like any other release rather than stranding every copy
// that was built from the mistake.
func Differs(current, latest string) (bool, error) {
	if current == "dev" {
		return false, ErrDevelopmentBuild
	}
	currentParts, ok := parseVersion(current)
	if !ok {
		return false, fmt.Errorf("invalid current version %q", current)
	}
	latestParts, ok := parseVersion(latest)
	if !ok {
		return false, fmt.Errorf("invalid latest version %q", latest)
	}
	return currentParts != latestParts, nil
}

func validVersion(version string) bool {
	_, ok := parseVersion(version)
	return ok
}

func parseVersion(version string) ([3]int, bool) {
	var parsed [3]int
	parts := strings.Split(version, ".")
	if len(parts) != len(parsed) {
		return parsed, false
	}
	for index, part := range parts {
		if part == "" {
			return parsed, false
		}
		for _, character := range part {
			if character < '0' || character > '9' {
				return parsed, false
			}
			parsed[index] = parsed[index]*10 + int(character-'0')
		}
	}
	return parsed, true
}
