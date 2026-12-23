package session

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"sync"

	"github.com/khanhsnd/vibe-db/internal/cloudauth"
	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
	"github.com/khanhsnd/vibe-db/internal/netproxy"
	"github.com/khanhsnd/vibe-db/internal/sshtunnel"
)

// Secrets is everything a connection is opened with that the profile does not hold: the password
// the *database* takes, what the *bastion* takes for a profile that reaches it through one — a
// password or the pass phrase of a private key — and what the *proxy* takes for a profile carried
// through one.
//
// A profile authenticating by a cloud identity leaves Password empty and it is minted here; see
// Open.
type Secrets struct {
	Password string
	SSH      string
	Proxy    string
}

type Session struct {
	ID            string
	Profile       domain.ConnectionProfile
	ServerVersion string

	driverSession driver.Session
	// tunnel is the bastion this session is carried over, and is nil for a direct connection.
	// It lives exactly as long as the session: closing one closes the other.
	tunnel *sshtunnel.Tunnel
}

type Manager struct {
	registry *driver.Registry

	mu       sync.RWMutex
	sessions map[string]*Session
}

func NewManager(registry *driver.Registry) *Manager {
	return &Manager{
		registry: registry,
		sessions: make(map[string]*Session),
	}
}

// Open dials a server, doing in order the four things that have to happen before an engine adapter
// is given anything: the profile is checked, the hops that carry the connection are stood up — the
// proxy first and the bastion through it — and the password is minted where the profile says it is
// not known but signed for. All of them are here rather than in an adapter because none of them
// varies by engine, and a read-only profile is wrapped here for the same reason: see the dependency
// rule in docs/architecture.md.
func (m *Manager) Open(
	ctx context.Context,
	profile domain.ConnectionProfile,
	secrets Secrets,
) (*Session, error) {
	if err := profile.Validate(); err != nil {
		return nil, err
	}

	engineDriver, err := m.registry.For(profile.Engine)
	if err != nil {
		return nil, err
	}

	// The proxy is the outer hop: it is how this machine reaches the network, so the bastion is
	// dialled *through* it and the database through the bastion. See domain.ProxyOptions.
	proxied, err := openProxy(profile.Proxy, secrets)
	if err != nil {
		return nil, err
	}

	tunnel, err := openTunnel(ctx, profile.SSH, secrets, proxied)
	if err != nil {
		return nil, err
	}

	// Anything that fails from here on has a tunnel to take down with it. A proxy holds no
	// connection of its own, so there is nothing of it to close.
	fail := func(err error) (*Session, error) {
		if tunnel != nil {
			tunnel.Close()
		}
		return nil, err
	}

	creds, err := credentials(ctx, profile, secrets)
	if err != nil {
		return fail(err)
	}

	driverSession, err := engineDriver.Open(ctx, profile, creds, carrier(tunnel, proxied))
	if err != nil {
		return fail(err)
	}

	// A read-only profile is wrapped **once, here**, so every half of the session the rest of the
	// app is handed — its schema, its accounts, its monitor, its rows — is already the guarded one.
	// See readOnly, which is the whole of that rule.
	if profile.Access.ReadOnly() {
		driverSession = readOnly{Session: driverSession, text: engineDriver.Text()}
	}

	info, err := driverSession.ServerInfo(ctx)
	if err != nil {
		driverSession.Close()
		return fail(err)
	}

	id, err := newID()
	if err != nil {
		driverSession.Close()
		return fail(err)
	}

	s := &Session{
		ID:            id,
		Profile:       profile,
		ServerVersion: info.Version,
		driverSession: driverSession,
		tunnel:        tunnel,
	}

	m.mu.Lock()
	m.sessions[id] = s
	m.mu.Unlock()

	return s, nil
}

// openTunnel takes the bastion's own options rather than a whole profile, because a connection to an
// **object store** is carried over one on exactly the same terms — see stores.go. The two hops are
// the one part of opening a connection that does not care what is at the far end of it.
func openTunnel(
	ctx context.Context,
	bastion domain.SSHTunnel,
	secrets Secrets,
	under driver.Dialer,
) (*sshtunnel.Tunnel, error) {
	if !bastion.Enabled {
		return nil, nil
	}

	var carried sshtunnel.Dial
	if under != nil {
		carried = sshtunnel.Dial(under)
	}
	return sshtunnel.Open(ctx, bastion, sshtunnel.Secrets{Secret: secrets.SSH}, carried)
}

// openProxy is the proxy as the rest of this file sees it: a function, and nil where there is none.
// It reaches nothing — a proxy is spoken to per connection — so a profile naming one that is not
// there fails on the first dial rather than here.
func openProxy(options domain.ProxyOptions, secrets Secrets) (driver.Dialer, error) {
	if !options.Enabled {
		return nil, nil
	}

	opened, err := netproxy.Open(options, netproxy.Secrets{Secret: secrets.Proxy})
	if err != nil {
		return nil, err
	}
	return opened.Dial, nil
}

// carrier is what the driver layer is handed: the innermost hop there is. A tunnel is already
// carried through the proxy, so where there is one it is the answer; where there is not, the proxy
// itself is; and where there is neither the connection is direct and this is nil.
//
// A typed nil pointer would not be nil once it were a `driver.Dialer`, which is exactly the bug that
// would make every direct connection try to dial through nothing.
func carrier(tunnel *sshtunnel.Tunnel, proxied driver.Dialer) driver.Dialer {
	if tunnel == nil {
		return proxied
	}
	return tunnel.Dial
}

// credentials is the password the database will be given. For most profiles it is the one the
// reader knows; for a cloud identity it is a token minted here, per connection, and never stored:
// it is good for minutes, and one read back out of a keychain later would only fail.
func credentials(
	ctx context.Context,
	profile domain.ConnectionProfile,
	secrets Secrets,
) (driver.Credentials, error) {
	switch profile.Auth {
	case domain.AuthAWSIAM:
		token, err := cloudauth.AWS(ctx, profile.Region, profile.Host, profile.Port, profile.User)
		return driver.Credentials{Password: token}, err

	case domain.AuthGoogleIAM:
		token, err := cloudauth.Google(ctx)
		return driver.Credentials{Password: token}, err

	default:
		return driver.Credentials{Password: secrets.Password}, nil
	}
}

func (m *Manager) Get(id string) (*Session, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	s, ok := m.sessions[id]
	if !ok {
		return nil, domain.ErrSessionNotFound
	}
	return s, nil
}

func (m *Manager) Close(id string) error {
	m.mu.Lock()
	s, ok := m.sessions[id]
	delete(m.sessions, id)
	m.mu.Unlock()

	if !ok {
		return domain.ErrSessionNotFound
	}
	return s.close()
}

// Ping asks the server whether the session can still reach it. It goes through the pool, so a
// connection the server cut is replaced on the way and the answer is about the server, not about
// one socket.
func (m *Manager) Ping(ctx context.Context, id string) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.Ping(ctx)
}

func (m *Manager) CloseAll() {
	m.mu.Lock()
	sessions := m.sessions
	m.sessions = make(map[string]*Session)
	m.mu.Unlock()

	for _, s := range sessions {
		s.close()
	}
}

// close takes the pools down first and the tunnel after them, because every one of those pools
// is carried over it. The session's own failure is what is reported: a tunnel that will not shut
// cleanly is not something the reader who pressed Disconnect can do anything about.
func (s *Session) close() error {
	err := s.driverSession.Close()
	if s.tunnel != nil {
		s.tunnel.Close()
	}
	return err
}

func (m *Manager) Databases(ctx context.Context, id string) ([]string, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, err
	}
	return s.driverSession.Databases(ctx)
}

func (m *Manager) Schemas(ctx context.Context, id, database string) ([]string, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, err
	}
	return s.driverSession.Schemas(ctx, database)
}

func (m *Manager) Objects(
	ctx context.Context,
	id string,
	ns driver.Namespace,
) (driver.Objects, error) {
	s, err := m.Get(id)
	if err != nil {
		return driver.Objects{}, err
	}
	return s.driverSession.Objects(ctx, ns)
}

func (m *Manager) TableList(
	ctx context.Context,
	id string,
	ns driver.Namespace,
) (driver.TableList, error) {
	s, err := m.Get(id)
	if err != nil {
		return driver.TableList{}, err
	}
	return s.driverSession.TableList(ctx, ns)
}

func (m *Manager) TableSchemas(
	ctx context.Context,
	id string,
	ns driver.Namespace,
) ([]driver.TableSchema, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, err
	}
	return s.driverSession.TableSchemas(ctx, ns)
}

// Schema hands out the DDL half of a session, so a schema change is one lookup here and
// then the driver's own method rather than a pass-through per statement.
func (m *Manager) Schema(id string) (driver.Schema, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, err
	}
	return s.driverSession, nil
}

// Security hands out the account half of a session, and the environment it would run in beside it.
// The two travel together for the reason Review's do: a change to an account carries a hazard, and
// turning that into a question the reader has to answer is `domain.Environment.NeedsConfirmation`'s.
func (m *Manager) Security(id string) (driver.Security, domain.Environment, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, "", err
	}
	return s.driverSession, s.Profile.Environment, nil
}

// Monitor hands out the half of a session that watches the server, and the environment it would run
// in beside it. The two travel together for the reason Security's do: ending one of a server's own
// processes carries a hazard, and turning that into a question the reader has to answer is
// `domain.Environment.NeedsConfirmation`'s.
func (m *Manager) Monitor(id string) (driver.Monitor, domain.Environment, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, "", err
	}
	return s.driverSession, s.Profile.Environment, nil
}

// Profiler hands out the half of a session that reads what the server already ran slowly, and the
// environment it would run in beside it — Monitor's arrangement exactly, and for the same reason:
// turning the recording on or throwing it away carries a hazard, and whether the reader has to
// answer for it is `domain.Environment.NeedsConfirmation`'s.
func (m *Manager) Profiler(id string) (driver.Profiler, domain.Environment, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, "", err
	}
	return s.driverSession, s.Profile.Environment, nil
}

func (m *Manager) TableRows(
	ctx context.Context,
	id string,
	page driver.TablePage,
) (driver.TableRows, error) {
	s, err := m.Get(id)
	if err != nil {
		return driver.TableRows{}, err
	}
	return s.driverSession.TableRows(ctx, page)
}

func (m *Manager) ColumnValues(
	ctx context.Context,
	id string,
	pick driver.ColumnPick,
) ([]string, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, err
	}
	return s.driverSession.ColumnValues(ctx, pick)
}

func (m *Manager) MatchingRows(
	ctx context.Context,
	id string,
	search driver.RowSearch,
) (driver.RowMatches, error) {
	s, err := m.Get(id)
	if err != nil {
		return driver.RowMatches{}, err
	}
	return s.driverSession.MatchingRows(ctx, search)
}

func (m *Manager) Query(
	ctx context.Context,
	id string,
	query driver.Query,
) (driver.QueryResult, error) {
	s, err := m.Get(id)
	if err != nil {
		return driver.QueryResult{}, err
	}
	return s.driverSession.Query(ctx, query)
}

// Text is the lexical half of the engine this session speaks: cutting a script into statements,
// laying it out, and reading what each statement will do. None of it needs the connection — it is
// reached through a session only because that is what the caller has, and what says which engine.
func (m *Manager) Text(id string) (driver.Text, error) {
	s, err := m.Get(id)
	if err != nil {
		return nil, err
	}

	engineDriver, err := m.registry.For(s.Profile.Engine)
	if err != nil {
		return nil, err
	}
	return engineDriver.Text(), nil
}

func (m *Manager) Split(id, script string) ([]string, error) {
	text, err := m.Text(id)
	if err != nil {
		return nil, err
	}
	return text.Split(script), nil
}

func (m *Manager) Format(id, script string) (string, error) {
	text, err := m.Text(id)
	if err != nil {
		return "", err
	}
	return text.Format(script), nil
}

// RenameLocal renames an alias or a WITH name of a script, and answers with the edits that do it.
func (m *Manager) RenameLocal(id, script string, offset int, name string) (driver.LocalRename, error) {
	text, err := m.Text(id)
	if err != nil {
		return driver.LocalRename{}, err
	}
	return text.RenameLocal(script, offset, name), nil
}

// Review reads what a script will do, and answers with the environment it would do it in — which
// is what turns a hazard into a question the reader has to answer. Pairing the two is the app
// layer's, through domain.Environment.NeedsConfirmation; this only hands over both halves.
func (m *Manager) Review(id, script string) (driver.Review, domain.Environment, error) {
	s, err := m.Get(id)
	if err != nil {
		return driver.Review{}, "", err
	}

	text, err := m.Text(id)
	if err != nil {
		return driver.Review{}, "", err
	}
	return text.Review(script), s.Profile.Environment, nil
}

func (m *Manager) UpdateCell(ctx context.Context, id string, edit driver.CellEdit) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.UpdateCell(ctx, edit)
}

func (m *Manager) InsertRow(ctx context.Context, id string, insert driver.RowInsert) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.InsertRow(ctx, insert)
}

func (m *Manager) DeleteRow(ctx context.Context, id string, removal driver.RowDelete) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.DeleteRow(ctx, removal)
}

// Begin, Commit and Rollback are the reader's own transaction, and they are the session's rather
// than a tab's for the reason the driver gives: a transaction is one connection, and this is what
// holds it. Anything the session runs between a Begin and its end runs inside it.
func (m *Manager) Begin(ctx context.Context, id string, ns driver.Namespace) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.Begin(ctx, ns)
}

func (m *Manager) Commit(ctx context.Context, id string) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.Commit(ctx)
}

func (m *Manager) Rollback(ctx context.Context, id string) error {
	s, err := m.Get(id)
	if err != nil {
		return err
	}
	return s.driverSession.Rollback(ctx)
}

// InTransaction asks no server anything, so a connection that has gone away answers `false`
// rather than an error: what it reports is whether *this* side is holding one open.
func (m *Manager) InTransaction(id string) bool {
	s, err := m.Get(id)
	if err != nil {
		return false
	}
	return s.driverSession.InTransaction()
}

func newID() (string, error) {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}
