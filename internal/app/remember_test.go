package app

import (
	"path/filepath"
	"testing"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/longvalue"
	profilefile "github.com/khanhsnd/vibe-db/internal/profile/jsonfile"
	"github.com/khanhsnd/vibe-db/internal/session"
)

type memorySecrets map[string]string

func (m memorySecrets) Set(id, password string) error { m[id] = password; return nil }
func (m memorySecrets) Delete(id string) error        { delete(m, id); return nil }
func (m memorySecrets) Get(id string) (string, error) {
	if v, ok := m[id]; ok {
		return v, nil
	}
	return "", domain.ErrPasswordNotFound
}

// A password typed into the prompt is kept when the reader asks for it — Save password turned on
// and the secret in the store — so the next start of the app, and an agent, find it there.
func TestRememberPasswordKeepsWhatThePromptWasGiven(t *testing.T) {
	profiles := profilefile.New(filepath.Join(t.TempDir(), "connections.json"))
	if err := profiles.Save(domain.ConnectionProfile{
		ID: "p", Name: "Prod", Engine: domain.EngineMySQL, Host: "db", Port: 3306, User: "root",
		Auth: domain.AuthPassword, TLS: domain.TLSOptions{Mode: domain.TLSPreferred},
	}); err != nil {
		t.Fatal(err)
	}
	secrets := memorySecrets{}
	api := NewConnectionAPI(profiles, secrets, session.NewManager(engines()), nil, nil, nil, longvalue.NewStore())

	got, err := api.RememberPassword("p", "s3cret")
	if err != nil {
		t.Fatal(err)
	}
	if !got.HasPassword || !got.SavePassword {
		t.Errorf("profile answered hasPassword=%v savePassword=%v, want both", got.HasPassword, got.SavePassword)
	}
	if secrets["p"] != "s3cret" {
		t.Errorf("stored %q", secrets["p"])
	}
	stored, _ := profiles.Get("p")
	if !stored.SavePassword {
		t.Error("Save password was not turned on in the saved profile")
	}
}
