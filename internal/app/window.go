package app

import (
	"encoding/json"

	"github.com/khanhsnd/vibe-db/internal/prefs"
)

// settingsKey is where the window keeps the reader's Options — `stores/settings.ts`. One field of
// it is read here, because it is the one setting the *window* has to know before there is a page:
// whether it is drawn translucent is fixed when the host creates it.
const settingsKey = "vibe-db.settings"

// Translucent says whether the window is to be created see-through — the platform's own blurred
// backdrop behind a page whose surfaces let it show. It is read once, before the window exists, so
// changing it takes a restart; how much shows through is the page's and changes at once. A file
// that cannot be read, or a setting never made, is an ordinary opaque window.
func Translucent() bool {
	path, err := prefs.DefaultPath()
	if err != nil {
		return false
	}
	values, err := prefs.New(path).All()
	if err != nil {
		return false
	}
	return translucentIn(values[settingsKey])
}

func translucentIn(raw string) bool {
	var settings struct {
		Translucent bool `json:"translucent"`
	}
	if raw == "" || json.Unmarshal([]byte(raw), &settings) != nil {
		return false
	}
	return settings.Translucent
}
