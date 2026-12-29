package app

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"time"

	"github.com/khanhsnd/vibe-db/internal/backup"
	"github.com/khanhsnd/vibe-db/internal/dbtool"
	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/longvalue"
	"github.com/khanhsnd/vibe-db/internal/profile"
	"github.com/khanhsnd/vibe-db/internal/schedule"
	"github.com/khanhsnd/vibe-db/internal/secret"
	"github.com/khanhsnd/vibe-db/internal/session"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	connectTimeout = 8 * time.Second
	// tunnelTimeout is what a connection through a bastion is given *on top of* the above: the
	// dial and the handshake are a hop of their own before the database has been reached at all.
	tunnelTimeout = 12 * time.Second
	// proxyTimeout is the same allowance for the hop in front of both. It is smaller than a
	// bastion's because a proxy negotiates and does not authenticate a key.
	proxyTimeout = 6 * time.Second
	queryTimeout = 15 * time.Second
	// pingTimeout bounds the liveness check the window runs on every open session — see Ping.
	pingTimeout = 5 * time.Second

	// noDeadline leaves a read bounded by StopTableRows rather than by a clock — see rowsTimeout.
	noDeadline = 0
)

type ConnectionAPI struct {
	apiContext

	profiles profile.Repository
	secrets  secret.Store
	sessions *session.Manager
	backups  *backup.Store
	// tools is where an engine's own dump and restore programs are found on this machine. It is
	// not a driver and not a session: nothing it runs is this app, and nothing it runs is SQL.
	tools *dbtool.Locator
	// tasks is the jobs this app runs on a clock, and scheduler is the clock itself. Neither knows
	// how to take a backup: what a task fires is the bound method beside it — see doTask.
	tasks     *schedule.Store
	scheduler *scheduler
	runs      *runRegistry
	// values holds what a page was too long to carry — see values.go.
	values *longvalue.Store
}

func NewConnectionAPI(
	profiles profile.Repository,
	secrets secret.Store,
	sessions *session.Manager,
	backups *backup.Store,
	tools *dbtool.Locator,
	tasks *schedule.Store,
	values *longvalue.Store,
) *ConnectionAPI {
	api := &ConnectionAPI{
		apiContext: newAPIContext(),
		profiles:   profiles,
		secrets:    secrets,
		sessions:   sessions,
		backups:    backups,
		tools:      tools,
		tasks:      tasks,
		runs:       newRunRegistry(),
		values:     values,
	}
	api.scheduler = newScheduler(api)
	return api
}

func (a *ConnectionAPI) ListProfiles() ([]Profile, error) {
	stored, err := a.profiles.List()
	if err != nil {
		return nil, wrapError(err)
	}

	out := make([]Profile, 0, len(stored))
	for _, p := range stored {
		out = append(out, a.profileDTO(p))
	}
	return out, nil
}

func (a *ConnectionAPI) SaveProfile(input ProfileInput) (Profile, error) {
	target := input.toDomain()

	if target.ID == "" {
		id, err := newProfileID()
		if err != nil {
			return Profile{}, wrapError(err)
		}
		target.ID = id
	}

	if err := target.Validate(); err != nil {
		return Profile{}, wrapError(err)
	}

	if err := a.profiles.Save(target); err != nil {
		return Profile{}, wrapError(err)
	}

	if err := a.persistPassword(target, input.Password); err != nil {
		return Profile{}, wrapError(err)
	}
	if err := a.persistSSHSecret(target, input.SSHSecret); err != nil {
		return Profile{}, wrapError(err)
	}
	if err := a.persistProxySecret(target, input.ProxySecret); err != nil {
		return Profile{}, wrapError(err)
	}

	return a.profileDTO(target), nil
}

func (a *ConnectionAPI) DeleteProfile(id string) error {
	if err := a.profiles.Delete(id); err != nil {
		return wrapError(err)
	}
	if err := a.secrets.Delete(id); err != nil {
		return wrapError(err)
	}
	if err := a.secrets.Delete(sshSecretKey(id)); err != nil {
		return wrapError(err)
	}
	if err := a.secrets.Delete(proxySecretKey(id)); err != nil {
		return wrapError(err)
	}
	return nil
}

func (a *ConnectionAPI) TestConnection(input ProfileInput) (TestResult, error) {
	target := input.toDomain()
	if err := target.Validate(); err != nil {
		return TestResult{}, wrapError(err)
	}

	secrets, err := a.resolveSecrets(target, input.Password, input.SSHSecret, input.ProxySecret)
	if err != nil {
		return TestResult{}, wrapError(err)
	}

	// A tunnel is dialled before the database is, so a profile that goes through one is given
	// room for both hops rather than being cut off part way through the first.
	ctx, cancel := a.withTimeout(openTimeout(target))
	defer cancel()

	started := time.Now()
	opened, err := a.sessions.Open(ctx, target, secrets)
	if err != nil {
		return TestResult{}, wrapError(err)
	}
	latency := time.Since(started)

	if err := a.sessions.Close(opened.ID); err != nil {
		return TestResult{}, wrapError(err)
	}

	return TestResult{
		ServerVersion: opened.ServerVersion,
		LatencyMs:     latency.Milliseconds(),
	}, nil
}

// Connect dials a stored profile. The password is the one the reader was prompted for, or empty
// to use whatever is stored — and a profile that authenticates by a cloud identity needs neither,
// since its password is minted at the moment of connecting.
func (a *ConnectionAPI) Connect(profileID, password string) (Session, error) {
	stored, err := a.profiles.Get(profileID)
	if err != nil {
		return Session{}, wrapError(err)
	}
	return a.open(stored, password)
}

// RememberPassword keeps a password the reader typed into the prompt, after it has connected — so
// the next start of the app, and every `vibe-db mcp` an agent starts, finds it in the credential
// store instead of asking again (an agent has nobody to ask). It turns the profile's Save password
// on, the box the reader would otherwise have had to find in the connection's dialog. A blank one
// keeps nothing: an empty password is what an unprompted connect already sends.
func (a *ConnectionAPI) RememberPassword(profileID, password string) (Profile, error) {
	stored, err := a.profiles.Get(profileID)
	if err != nil {
		return Profile{}, wrapError(err)
	}
	if stored.Auth.Minted() || password == "" {
		return a.profileDTO(stored), nil
	}
	if !stored.SavePassword {
		stored.SavePassword = true
		if err := a.profiles.Save(stored); err != nil {
			return Profile{}, wrapError(err)
		}
	}
	if err := a.secrets.Set(stored.ID, password); err != nil {
		return Profile{}, wrapError(err)
	}
	return a.profileDTO(stored), nil
}

// open is Connect after the profile has been read, so an agent's session — which is opened from
// the profile ForAgent answers with rather than the stored one — is dialled the one way there is.
func (a *ConnectionAPI) open(stored domain.ConnectionProfile, password string) (Session, error) {
	secrets, err := a.resolveSecrets(stored, password, "", "")
	if err != nil {
		return Session{}, wrapError(err)
	}

	ctx, cancel := a.withTimeout(openTimeout(stored))
	defer cancel()

	opened, err := a.sessions.Open(ctx, stored, secrets)
	if err != nil {
		return Session{}, wrapError(err)
	}

	return Session{
		ID:            opened.ID,
		ProfileID:     stored.ID,
		Target:        stored.Target(),
		ServerVersion: opened.ServerVersion,
		// What is refused is decided once, by the profile the session was opened from, and travels
		// with the session. Nothing in the frontend re-derives it — see domain.Access.
		ReadOnly: stored.Access.ReadOnly(),
	}, nil
}

func (a *ConnectionAPI) Disconnect(sessionID string) error {
	return wrapError(a.sessions.Close(sessionID))
}

// Ping says whether an open session can still reach its server — what keeps the window's
// `Connected` honest after the network or the server has gone away. It is short on purpose: a
// server that takes longer than pingTimeout to answer a ping is not one a reader can work with.
func (a *ConnectionAPI) Ping(sessionID string) error {
	ctx, cancel := a.withTimeout(pingTimeout)
	defer cancel()
	return wrapError(a.sessions.Ping(ctx, sessionID))
}

func (a *ConnectionAPI) ListDatabases(sessionID string) ([]string, error) {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	names, err := a.sessions.Databases(ctx, sessionID)
	if err != nil {
		return nil, wrapError(err)
	}
	return names, nil
}

// ListSchemas answers with nothing for an engine whose database is its schema, which is how
// the tree knows not to draw a level there.
func (a *ConnectionAPI) ListSchemas(sessionID, database string) ([]string, error) {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	names, err := a.sessions.Schemas(ctx, sessionID, database)
	if err != nil {
		return nil, wrapError(err)
	}
	return names, nil
}

// LoadObjects answers with everything the tree draws a folder for under a namespace, in one
// call, because opening any one of those folders needs every folder's count.
func (a *ConnectionAPI) LoadObjects(sessionID string, ns Namespace) (Objects, error) {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	objects, err := a.sessions.Objects(ctx, sessionID, ns.toDriver())
	if err != nil {
		return Objects{}, wrapError(err)
	}
	return toObjectsDTO(objects), nil
}

// LoadTableList answers with what the engine's catalogue keeps about the tables of a namespace,
// which is what the Tables folder opens. The columns are the engine's own, so this side neither
// names them nor formats a single value of them.
func (a *ConnectionAPI) LoadTableList(sessionID string, ns Namespace) (TableList, error) {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	list, err := a.sessions.TableList(ctx, sessionID, ns.toDriver())
	if err != nil {
		return TableList{}, wrapError(err)
	}
	return toTableListDTO(list), nil
}

func (a *ConnectionAPI) LoadTableSchemas(sessionID string, ns Namespace) ([]TableSchema, error) {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	tables, err := a.sessions.TableSchemas(ctx, sessionID, ns.toDriver())
	if err != nil {
		return nil, wrapError(err)
	}
	return toTableSchemaDTOs(tables), nil
}

// LoadTableRows reads one window onto a table's rows.
//
// A bounded page is answered whole. A page that asked for **every** row and minted a run id is
// streamed instead: its rows are emitted as EventRows batches and the answer carries the columns
// and the total alone, because a million rows cannot cross the bridge as one JavaScript string.
// Such a read is given no deadline either — how long every row of a table takes is not knowable,
// and a clock that cuts it off is the very failure All exists to avoid — so StopTableRows is what
// bounds it, and the batches are what make stopping a real choice rather than a guess.
func (a *ConnectionAPI) LoadTableRows(sessionID string, page TablePageInput) (TableRows, error) {
	target := page.toDriver()

	streamed := target.Limit <= 0 && page.RunID != ""
	shelf := shelfFor(page.Shorten, page.RunID)
	if shelf != nil {
		target.Keep = shelf
		// However the read ends: a stopped one leaves the rows that did arrive on screen.
		defer a.values.Put(shelf)
	}
	if streamed {
		target.Stream = a.streamRows(page.RunID, shelf)
	}

	ctx, release := a.runs.begin(a.ctx, page.RunID, rowsTimeout(streamed))
	defer release()

	rows, err := a.sessions.TableRows(ctx, sessionID, target)
	if err != nil {
		return TableRows{}, wrapError(stopped(ctx, err))
	}
	if shelf != nil {
		shelf.KeepRows(rows.Rows)
	}
	return toTableRowsDTO(rows, target), nil
}

// LoadColumnValues lists the values one column actually holds, which is what the filter builder
// offers to pick from rather than making the reader type one. NULL is not among them: the
// `is NULL` operator is how a reader reaches it, and a list cannot say the difference.
func (a *ConnectionAPI) LoadColumnValues(sessionID string, in ColumnValuesInput) ([]string, error) {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	values, err := a.sessions.ColumnValues(ctx, sessionID, driver.ColumnPick{
		Namespace: in.Namespace.toDriver(),
		Table:     in.Table,
		Column:    in.Column,
		Limit:     ColumnValueLimit,
	})
	if err != nil {
		return nil, wrapError(err)
	}
	return values, nil
}

// StopTableRows stops the read with this id. An unknown id is ignored: the read may have
// finished between the click and this call, the same contract QueryAPI.Cancel has.
func (a *ConnectionAPI) StopTableRows(runID string) {
	a.runs.cancel(runID)
}

// rowsTimeout is the ordinary read deadline for a bounded page and none at all for a streamed
// one. An unbounded read that did *not* ask to be streamed keeps the deadline, because nothing
// on the other side could stop it.
func rowsTimeout(streamed bool) time.Duration {
	if streamed {
		return noDeadline
	}
	return queryTimeout
}

// streamRows pushes a read to the frontend as it goes: its rows batch by batch, and its count on
// its own clock. Emitting is all either half does — both run on the goroutine doing the scan, so
// anything slower here is time the read spends waiting.
func (a *ConnectionAPI) streamRows(runID string, shelf *longvalue.Shelf) *driver.RowStream {
	return &driver.RowStream{
		Rows: func(batch [][]*string) {
			if shelf != nil {
				shelf.KeepRows(batch)
			}
			wailsruntime.EventsEmit(a.ctx, EventRows, RowsBatch{RunID: runID, Rows: batch})
		},
		Counted: func(fetched int) {
			wailsruntime.EventsEmit(a.ctx, EventRowsCounted, RowsCounted{
				RunID:   runID,
				Fetched: fetched,
			})
		},
	}
}

func (a *ConnectionAPI) UpdateCell(sessionID string, edit CellEditInput) error {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	write := edit.toDriver()
	if err := errors.Join(a.wholeValue(&write.Value), a.wholeKey(write.Key)); err != nil {
		return wrapError(err)
	}
	return wrapError(a.sessions.UpdateCell(ctx, sessionID, write))
}

func (a *ConnectionAPI) InsertRow(sessionID string, insert RowInsertInput) error {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	write := insert.toDriver()
	for column, value := range write.Values {
		if err := a.wholeValue(&value); err != nil {
			return wrapError(err)
		}
		write.Values[column] = value
	}
	return wrapError(a.sessions.InsertRow(ctx, sessionID, write))
}

func (a *ConnectionAPI) DeleteRow(sessionID string, removal RowDeleteInput) error {
	ctx, cancel := a.withTimeout(queryTimeout)
	defer cancel()

	write := removal.toDriver()
	if err := a.wholeKey(write.Key); err != nil {
		return wrapError(err)
	}
	return wrapError(a.sessions.DeleteRow(ctx, sessionID, write))
}

// openTimeout is how long a connection is given to come up, and it is a *sum of hops*: a proxy is
// one, a bastion behind it is another, and the database behind both is the third. Cutting a later
// hop off because an earlier one took its time would report a working server as unreachable.
func openTimeout(target domain.ConnectionProfile) time.Duration {
	timeout := connectTimeout
	if target.Proxy.Enabled {
		timeout += proxyTimeout
	}
	if target.SSH.Enabled {
		timeout += tunnelTimeout
	}
	return timeout
}

// refuseReadOnly holds back something a read-only connection would not send. It exists for the one
// write that no session carries — one of the engine's **own** programs, which opens its own
// connection — and is not a second guard: every other write in the app goes through the session, and
// `session.readOnly` is where those are refused. See docs/features/read-only.md.
func (a *ConnectionAPI) refuseReadOnly(sessionID, what string) error {
	held, err := a.sessions.Get(sessionID)
	if err != nil {
		return err
	}
	if held.Profile.Access.ReadOnly() {
		return domain.ReadOnly(what)
	}
	return nil
}

// sshSecretKey is where a bastion's own secret lives in the credential store. The store is keyed by
// string and a profile has up to three secrets rather than one, so the connection's password keeps
// the profile's id and the other two take a suffix — one profile, three entries, all deleted with
// it.
func sshSecretKey(profileID string) string {
	return profileID + ":ssh"
}

// proxySecretKey is the third of them, and follows the same rule.
func proxySecretKey(profileID string) string {
	return profileID + ":proxy"
}

// resolveSecrets is what a connection is opened with: whatever was typed just now, falling back to
// what is stored. A blank one is not an error — a server with no password is ordinary, and so is a
// profile whose password was never saved, which is what the prompt is for.
func (a *ConnectionAPI) resolveSecrets(
	target domain.ConnectionProfile,
	password, sshSecret, proxySecret string,
) (session.Secrets, error) {
	// A minted password is signed for at the moment of connecting, so nothing typed or stored is
	// read for one: passing a stale token along would fail in a way that looked like a bad
	// password rather than like an expired identity.
	if target.Auth.Minted() {
		password = ""
	} else if password == "" {
		stored, err := a.storedSecret(target, target.ID)
		if err != nil {
			return session.Secrets{}, err
		}
		password = stored
	}

	if sshSecret == "" && target.SSH.Enabled {
		stored, err := a.storedSecret(target, sshSecretKey(target.ID))
		if err != nil {
			return session.Secrets{}, err
		}
		sshSecret = stored
	}

	if proxySecret == "" && target.Proxy.Enabled {
		stored, err := a.storedSecret(target, proxySecretKey(target.ID))
		if err != nil {
			return session.Secrets{}, err
		}
		proxySecret = stored
	}

	return session.Secrets{Password: password, SSH: sshSecret, Proxy: proxySecret}, nil
}

// storedSecret reads one entry of the credential store, answering blank where the profile does not
// keep its secrets or nothing has been kept yet.
func (a *ConnectionAPI) storedSecret(target domain.ConnectionProfile, key string) (string, error) {
	if !target.SavePassword || target.ID == "" {
		return "", nil
	}

	stored, err := a.secrets.Get(key)
	if errors.Is(err, domain.ErrPasswordNotFound) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return stored, nil
}

func (a *ConnectionAPI) persistPassword(target domain.ConnectionProfile, password string) error {
	return a.persistSecret(target, target.ID, password)
}

func (a *ConnectionAPI) persistSSHSecret(target domain.ConnectionProfile, secret string) error {
	// A tunnel that has been turned off keeps no pass phrase, the same rule the password follows
	// when a profile stops saving one.
	if !target.SSH.Enabled {
		return a.secrets.Delete(sshSecretKey(target.ID))
	}
	return a.persistSecret(target, sshSecretKey(target.ID), secret)
}

func (a *ConnectionAPI) persistProxySecret(target domain.ConnectionProfile, secret string) error {
	if !target.Proxy.Enabled {
		return a.secrets.Delete(proxySecretKey(target.ID))
	}
	return a.persistSecret(target, proxySecretKey(target.ID), secret)
}

// persistSecret writes one entry, and forgets it where the profile has stopped keeping secrets.
// A blank secret leaves what is stored alone, which is what "leave it blank to keep the saved
// password" means in the dialog.
func (a *ConnectionAPI) persistSecret(
	target domain.ConnectionProfile,
	key, secret string,
) error {
	if !target.SavePassword {
		return a.secrets.Delete(key)
	}
	if secret == "" {
		return nil
	}
	return a.secrets.Set(key, secret)
}

// profileDTO answers the three questions the dialog asks about secrets it must never be shown: is
// there a password stored, is there a pass phrase for the bastion, and is there one for the proxy.
func (a *ConnectionAPI) profileDTO(target domain.ConnectionProfile) Profile {
	return toProfileDTO(
		target,
		a.hasSecret(target, target.ID),
		target.SSH.Enabled && a.hasSecret(target, sshSecretKey(target.ID)),
		target.Proxy.Enabled && a.hasSecret(target, proxySecretKey(target.ID)),
	)
}

func (a *ConnectionAPI) hasSecret(target domain.ConnectionProfile, key string) bool {
	if !target.SavePassword {
		return false
	}
	_, err := a.secrets.Get(key)
	return err == nil
}

func newProfileID() (string, error) {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}
