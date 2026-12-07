// Package prefs keeps what the window remembers between starts — the theme, a pane's size, a
// diagram's arrangement, a saved query — in one file of ours in the reader's configuration
// directory, beside connections.json, rather than in the WebView's own storage.
//
// The WebView's storage was the wrong place for three reasons: it is capped at a few megabytes,
// which a library of saved queries and a dozen diagrams can reach; it lives in a folder the
// WebView names after the executable, so a portable copy unzipped under another name started from
// nothing; and it is a folder nobody can find to back up. This file is plain JSON, written
// whole and renamed into place by `jsonstore`, readable by this account alone (`0600`), and
// locked across processes. **No secret is ever a preference**: a password is the credential
// store's, and nothing here is one.
package prefs

import "github.com/khanhsnd/vibe-db/internal/jsonstore"

const (
	fileName = "preferences.json"
	version  = 1
)

type document struct {
	Version int               `json:"version"`
	Values  map[string]string `json:"values"`
}

// File is the preferences document at one path. A value is the string the window stored, which
// is what `Storage.setItem` takes; the window decides what it means.
type File struct {
	file *jsonstore.File[document]
}

func New(path string) *File {
	return &File{file: jsonstore.New[document](path)}
}

func DefaultPath() (string, error) {
	return jsonstore.Path(fileName)
}

// All answers every value kept, read in one go at start-up so the window can read them as
// synchronously as it read its old storage.
func (f *File) All() (map[string]string, error) {
	doc, err := f.file.Read()
	if err != nil {
		return nil, err
	}
	if doc.Values == nil {
		return map[string]string{}, nil
	}
	return doc.Values, nil
}

// Set writes the given values and removes the ones named in remove, in one write. A batch rather
// than one key at a time, because a pane being dragged changes its size many times a second and
// the window hands over only the last of them.
func (f *File) Set(values map[string]string, remove []string) error {
	return f.file.Update(func(doc *document) error {
		doc.Version = version
		if doc.Values == nil {
			doc.Values = map[string]string{}
		}
		for k, v := range values {
			doc.Values[k] = v
		}
		for _, k := range remove {
			delete(doc.Values, k)
		}
		return nil
	})
}
