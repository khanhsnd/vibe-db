package app

import (
	"strings"
	"time"

	"github.com/khanhsnd/vibe-db/internal/compare"
	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

const (
	DefaultPageSize  = 100
	DefaultQueryRows = 1000

	// ColumnValueLimit caps the values the filter builder offers to pick from. A column of a
	// million rows is not a list anybody scrolls, and the box beside the list takes whatever the
	// list does not hold.
	ColumnValueLimit = 200

	// AllRows asks for every row rather than a page or a capped read. Bounded reads are what
	// keep the memory numbers honest, so lifting the bound is opt-in from a toolbar and never
	// a default: a missing or nonsensical count still falls back to the default above, which
	// means the Go zero value cannot accidentally mean unbounded.
	AllRows = -1
)

// TLSSettings is the transport half of a profile on the wire. Every path is a path on the
// reader's own machine and is only ever read there — nothing in it crosses to a server.
type TLSSettings struct {
	Mode       string `json:"mode"`
	RootCert   string `json:"rootCert"`
	ClientCert string `json:"clientCert"`
	ClientKey  string `json:"clientKey"`
	ServerName string `json:"serverName"`
}

// SSHSettings is the bastion half. The pass phrase or password it needs is *not* here: it is a
// secret and travels in ProfileInput.SSHSecret on its way in, and never comes back out.
type SSHSettings struct {
	Enabled       bool   `json:"enabled"`
	Host          string `json:"host"`
	Port          int    `json:"port"`
	User          string `json:"user"`
	Auth          string `json:"auth"`
	KeyPath       string `json:"keyPath"`
	KnownHosts    string `json:"knownHosts"`
	StrictHostKey bool   `json:"strictHostKey"`
}

// ProxySettings is the outer hop: the SOCKS5 or HTTP proxy every connection of this profile is
// carried through, the bastion included. Its password is *not* here either — it travels in
// ProfileInput.ProxySecret on its way in, and never comes back out.
type ProxySettings struct {
	Enabled bool   `json:"enabled"`
	Kind    string `json:"kind"`
	Host    string `json:"host"`
	Port    int    `json:"port"`
	User    string `json:"user"`
}

type Profile struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Engine      string `json:"engine"`
	Environment string `json:"environment"`
	// Colour is the tint the sidebar draws this connection and everything under it in. It is the
	// one field of a profile no server hears about — see domain.Colour.
	Colour string `json:"colour"`
	// Access is what this connection will be let do at all — `''` for read and write, `read-only`
	// for a connection that refuses to send anything that writes. See domain.Access.
	Access string `json:"access"`
	// MCP says an AI agent may read this connection through `vibe-db mcp` — see
	// domain.ConnectionProfile.ForAgent, which is why it is never more than a read.
	MCP      bool   `json:"mcp"`
	Host     string `json:"host"`
	Port     int    `json:"port"`
	User     string `json:"user"`
	Database string `json:"database"`
	Auth     string `json:"auth"`
	Region   string `json:"region"`

	TLS   TLSSettings   `json:"tls"`
	SSH   SSHSettings   `json:"ssh"`
	Proxy ProxySettings `json:"proxy"`

	SavePassword bool `json:"savePassword"`
	HasPassword  bool `json:"hasPassword"`
	// HasSSHSecret is the same fact about the bastion's own secret, so the dialog can say a pass
	// phrase is already stored rather than making the reader type one they have saved.
	HasSSHSecret bool `json:"hasSshSecret"`
	// HasProxySecret is the third of them, about the proxy's own password.
	HasProxySecret bool `json:"hasProxySecret"`
}

type ProfileInput struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Engine      string `json:"engine"`
	Environment string `json:"environment"`
	Colour      string `json:"colour"`
	Access      string `json:"access"`
	MCP         bool   `json:"mcp"`
	Host        string `json:"host"`
	Port        int    `json:"port"`
	User        string `json:"user"`
	Password    string `json:"password"`
	Database    string `json:"database"`
	Auth        string `json:"auth"`
	Region      string `json:"region"`

	TLS   TLSSettings   `json:"tls"`
	SSH   SSHSettings   `json:"ssh"`
	Proxy ProxySettings `json:"proxy"`
	// SSHSecret is the bastion's password, or the pass phrase of its private key. Blank means
	// "keep whatever is stored", exactly as a blank Password does.
	SSHSecret string `json:"sshSecret"`
	// ProxySecret is the proxy's own password, and follows the same rule.
	ProxySecret string `json:"proxySecret"`

	SavePassword bool `json:"savePassword"`
}

type TestResult struct {
	ServerVersion string `json:"serverVersion"`
	LatencyMs     int64  `json:"latencyMs"`
}

type Session struct {
	ID            string `json:"id"`
	ProfileID     string `json:"profileId"`
	Target        string `json:"target"`
	ServerVersion string `json:"serverVersion"`
	// ReadOnly says this connection refuses to send anything that writes. It travels on the
	// **session** rather than being looked up from the profile, for the reason `confirm` travels on
	// a statement: it is what a surface draws itself from, and nothing in the frontend re-derives
	// what is refused — see domain.Access.
	ReadOnly bool `json:"readOnly"`
}

// Namespace is where a table lives. Schema is empty on MySQL, whose database is its schema.
type Namespace struct {
	Database string `json:"database"`
	Schema   string `json:"schema"`
}

// TableSortInput is the column the reader sorted by. An empty Column means none, and the
// table falls back to its primary key.
type TableSortInput struct {
	Column     string `json:"column"`
	Descending bool   `json:"descending"`
}

// criterionGroup is the kind a TableCriterionInput carries when it is parentheses rather than a
// condition. Anything else is read as a condition, which the driver then refuses if its operator
// is one no engine knows — so one place says no rather than two.
const criterionGroup = "group"

// TableCriterionInput is one node of the tree the reader narrowed a read by, flattened for the
// wire: kind says whether it is a condition on one column or a group of further nodes, and the
// fields belonging to the other kind go unread. One struct rather than two because JSON carries
// no union, and the frontend's own Criterion is this same shape.
//
// Operator is a token from a fixed list rather than the operator spelled out — see
// driver.TableFilterOp — and how many values it takes is its own business.
type TableCriterionInput struct {
	Kind        string                `json:"kind"`
	Column      string                `json:"column"`
	Operator    string                `json:"operator"`
	Values      []string              `json:"values"`
	Conjunction string                `json:"conjunction"`
	Children    []TableCriterionInput `json:"children"`
}

type TablePageInput struct {
	Namespace
	Table string `json:"table"`
	// RunID is minted by the caller so that a read can be stopped before it answers, and so the
	// batches of a streamed read can be told from another tab's. An empty one asks for an
	// ordinary read, bounded by a deadline and answered whole — see LoadTableRows.
	RunID  string           `json:"runId"`
	Limit  int              `json:"limit"`
	Offset int              `json:"offset"`
	Sort   []TableSortInput `json:"sort"`
	// Filter is the root of the condition tree, and is therefore always a group.
	Filter TableCriterionInput `json:"filter"`
	// Whole asks for values as they are rather than for as much of one as a row can carry, and is set
	// by a read of one row that is going to be looked at whole — see driver.TablePage.Whole.
	Whole bool `json:"whole"`
	// Shorten keeps the long values on this side and sends the front of each — see values.go.
	Shorten bool `json:"shorten"`
}

// ColumnValuesInput names the column a filter's value is picked from. The cap on the answer is
// this side's rather than the caller's — see ColumnValueLimit.
type ColumnValuesInput struct {
	Namespace
	Table  string `json:"table"`
	Column string `json:"column"`
}

type TableColumn struct {
	Name       string  `json:"name"`
	Type       string  `json:"type"`
	FullType   string  `json:"fullType"`
	Nullable   bool    `json:"nullable"`
	PrimaryKey bool    `json:"primaryKey"`
	Default    *string `json:"default"`
	// What somebody wrote about this column on the server, and `''` both for a column nobody has
	// described and on an engine with nowhere to keep one — see `EngineInfo.hasColumnComments`,
	// which is what tells the two apart.
	Comment string `json:"comment"`
}

// TableRows is one page of a table. `statement` is the read that produced it, exactly as it ran,
// so the status line under the grid can show it and a reader can copy it into an editor.
type TableRows struct {
	Columns   []TableColumn `json:"columns"`
	Rows      [][]*string   `json:"rows"`
	Total     int64         `json:"total"`
	Limit     int           `json:"limit"`
	Offset    int           `json:"offset"`
	Statement string        `json:"statement"`
}

// TableList is one row per table of a namespace: its name in the first column, then whatever
// else the engine's catalogue keeps about it — see driver.TableList for why the columns are the
// engine's own rather than a fixed set.
type TableList struct {
	Columns []TableColumn `json:"columns"`
	Rows    [][]*string   `json:"rows"`
}

type TableSchema struct {
	Name    string   `json:"name"`
	Columns []string `json:"columns"`
}

// RoutineInfo is one stored function or procedure. The arguments travel with the name because on
// PostgreSQL the name alone does not name one — two functions may share it — and what is addressed
// by all three is the `SourceRef` a drop and a definition read are both made from.
type RoutineInfo struct {
	Name      string `json:"name"`
	Procedure bool   `json:"procedure"`
	Arguments string `json:"arguments"`
}

// TriggerInfo is one trigger, named beside the table it fires on. Both travel back into a drop and
// into a definition read, because on PostgreSQL the name alone does not name one — a trigger name
// there is unique per table.
type TriggerInfo struct {
	Name  string `json:"name"`
	Table string `json:"table"`
}

// SourceRef names one view, routine or trigger on the wire. `Kind` is `view`, `function`,
// `procedure` or `trigger` and is checked against those four before anything spells a statement
// with it — see sourceKinds, which is what keeps a word off the wire out of a DROP.
type SourceRef struct {
	Kind      string `json:"kind"`
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
	// Table is the table a trigger fires on, and empty for every other kind.
	Table string `json:"table"`
}

// Source is one view, routine or trigger as the statement that declares it.
type Source struct {
	Kind      string `json:"kind"`
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
	Table     string `json:"table"`
	// Definition is the whole statement, which on four of the five engines is the server's own
	// words for it. It carries its own semicolons and is still one statement, so nothing that
	// runs it splits it and no reader has to say DELIMITER.
	Definition string `json:"definition"`
}

// SourceSaveInput is a definition on its way back. A blank name in `replaces` means there is
// nothing there yet, which is what the editor sends for an object being declared.
type SourceSaveInput struct {
	Replaces   SourceRef `json:"replaces"`
	Definition string    `json:"definition"`
}

// RoutineParam is one parameter a routine declares, as the catalogue keeps it. `mode` is `in`,
// `out` or `inout` and is checked against those three before anything spells a call with it — see
// paramModes. `type` is the engine's own spelling, which is what the reader is shown beside the box
// and what a variable receiving an OUT value is declared as.
type RoutineParam struct {
	Name string `json:"name"`
	Mode string `json:"mode"`
	Type string `json:"type"`
}

// RoutineArgInput is one parameter with the value the reader gave it. A `null` value is the keyword
// rather than the word, and is what every OUT parameter carries — there being nothing to give one.
type RoutineArgInput struct {
	Name  string  `json:"name"`
	Mode  string  `json:"mode"`
	Type  string  `json:"type"`
	Value *string `json:"value"`
}

// RoutineCallInput is one routine and the values its parameters take. The routine travels as a
// whole `SourceRef` for the reason a definition read does: on PostgreSQL the name alone does not
// name one.
type RoutineCallInput struct {
	Routine SourceRef         `json:"routine"`
	Args    []RoutineArgInput `json:"args"`
}

// Objects is everything the tree draws a folder for under a namespace, read in one call
// because opening any one folder needs every folder's count.
type Objects struct {
	Tables   []string      `json:"tables"`
	Views    []string      `json:"views"`
	Routines []RoutineInfo `json:"routines"`
	Triggers []TriggerInfo `json:"triggers"`
	// The three folders an engine may not have at all. Each is empty where it has not, and the tree
	// draws no folder for one — see `EngineInfo.hasMaterializedViews`, `hasSequences`, `hasEvents`.
	MaterializedViews []string `json:"materializedViews"`
	Sequences         []string `json:"sequences"`
	Events            []string `json:"events"`
	// How many keys the namespace holds, on an engine whose namespace is a key space, and zero on
	// one whose namespace is counted by the lists above — see driver.Objects.
	KeyCount int64 `json:"keyCount"`
}

type IndexInfo struct {
	Name    string   `json:"name"`
	Columns []string `json:"columns"`
	Unique  bool     `json:"unique"`
	Primary bool     `json:"primary"`
	Method  string   `json:"method"`
}

type ForeignKeyInfo struct {
	Name              string   `json:"name"`
	Columns           []string `json:"columns"`
	ReferencedSchema  string   `json:"referencedSchema"`
	ReferencedTable   string   `json:"referencedTable"`
	ReferencedColumns []string `json:"referencedColumns"`
	OnUpdate          string   `json:"onUpdate"`
	OnDelete          string   `json:"onDelete"`
}

// PartitionInfo is one piece a table's rows are stored in. `method` and `expression` are facts of
// the *table* repeated on each of its pieces, and `bounds` is the piece's own — what it holds, in
// the engine's own words. `rows` is what the server estimates and is null where it has no number.
type PartitionInfo struct {
	Name       string `json:"name"`
	Method     string `json:"method"`
	Expression string `json:"expression"`
	Bounds     string `json:"bounds"`
	Rows       *int64 `json:"rows"`
}

// PartitionInput is a partition as the reader declares it. `bounds` is their own clause and reaches
// the statement verbatim, the way a column's type does — see driver.PartitionSpec for why.
type PartitionInput struct {
	Name   string `json:"name"`
	Bounds string `json:"bounds"`
}

// TableStructure is a table's shape rather than its rows: what the tree draws under a table
// and what the designer shows.
type TableStructure struct {
	Columns     []TableColumn    `json:"columns"`
	Indexes     []IndexInfo      `json:"indexes"`
	ForeignKeys []ForeignKeyInfo `json:"foreignKeys"`
	// Empty both for a table that is not partitioned and on an engine that does not partition at
	// all — see `EngineInfo.hasPartitions`, which is what tells the two apart.
	Partitions []PartitionInfo `json:"partitions"`
}

// IndexInput is an index as the designer declares it. `method` reaches the statement verbatim,
// the way a column's type does, and an empty one takes the engine's own default.
type IndexInput struct {
	Name    string   `json:"name"`
	Columns []string `json:"columns"`
	Unique  bool     `json:"unique"`
	Method  string   `json:"method"`
}

// ForeignKeyInput is a referential constraint as the designer declares it. `referencedSchema`
// is whichever part of a namespace the engine qualifies a table by, and is empty for a table in
// the same namespace as the one holding the key.
type ForeignKeyInput struct {
	Name              string   `json:"name"`
	Columns           []string `json:"columns"`
	ReferencedSchema  string   `json:"referencedSchema"`
	ReferencedTable   string   `json:"referencedTable"`
	ReferencedColumns []string `json:"referencedColumns"`
	OnUpdate          string   `json:"onUpdate"`
	OnDelete          string   `json:"onDelete"`
}

// ColumnInput is a column as the dialog declares it. Type carries its length and scale —
// `varchar(255)`, `numeric(10,2)` — and Default is an expression, since that is what a
// server-side default is; both reach the statement verbatim, DDL having nothing to bind.
type ColumnInput struct {
	Name       string  `json:"name"`
	Type       string  `json:"type"`
	Nullable   bool    `json:"nullable"`
	Default    *string `json:"default"`
	PrimaryKey bool    `json:"primaryKey"`
	// What the column is to be described as, quoted as a string literal on its way into a statement.
	// An empty one is a column with nothing written about it, and setting it back to empty is what
	// clears a description — the rule an altered column already follows for its default.
	Comment string `json:"comment"`
}

type TableSpecInput struct {
	Namespace
	Table   string        `json:"table"`
	Columns []ColumnInput `json:"columns"`
}

// DatabaseSpecInput is a CREATE DATABASE as the dialog declares it. A field an engine has no
// concept of arrives blank rather than being left out of the shape, since one dialog fills it
// for both and the driver is what decides which parts it reads.
type DatabaseSpecInput struct {
	Name string `json:"name"`
	// FirstCollection is the collection a new MongoDB database is made with, a document store
	// having no way to hold an empty one. Blank there is a database the session only remembers until
	// it is given one; every other engine leaves it blank and ignores it.
	FirstCollection  string   `json:"firstCollection"`
	Owner            string   `json:"owner"`
	Template         string   `json:"template"`
	Encoding         string   `json:"encoding"`
	Collation        string   `json:"collation"`
	CType            string   `json:"ctype"`
	Tablespace       string   `json:"tablespace"`
	ConnectionLimit  int      `json:"connectionLimit"`
	AllowConnections bool     `json:"allowConnections"`
	IsTemplate       bool     `json:"isTemplate"`
	Comment          string   `json:"comment"`
	Extensions       []string `json:"extensions"`
}

// DatabaseOptions is what the New Database dialog fills its lists from. An engine answers with
// nothing for a list it has no such concept of, which is how the dialog knows not to draw it.
type DatabaseOptions struct {
	Owners      []string `json:"owners"`
	Templates   []string `json:"templates"`
	Encodings   []string `json:"encodings"`
	Collations  []string `json:"collations"`
	Tablespaces []string `json:"tablespaces"`
	Extensions  []string `json:"extensions"`
}

// AccountRef names one user or role. `host` is MySQL's, where an account *is* the pair; `database`
// is SQL Server's and MongoDB's, where an account belongs to one. Both are empty everywhere else —
// see driver.AccountRef.
type AccountRef struct {
	Name     string `json:"name"`
	Host     string `json:"host"`
	Database string `json:"database"`
}

// AccountList is one row per account, in the columns this engine's catalogue keeps — the
// arrangement TableList has. `refs` runs parallel to `rows` and is what a row is acted on by, so
// nothing on the frontend reads a name back out of a column.
type AccountList struct {
	Columns []TableColumn `json:"columns"`
	Rows    [][]*string   `json:"rows"`
	Refs    []AccountRef  `json:"refs"`
}

// Grant is one privilege an account holds, on one thing. One privilege to a Grant, which is what
// makes the difference between what the server holds and what the editor drew plain set arithmetic.
type Grant struct {
	Level     string   `json:"level"`
	Database  string   `json:"database"`
	Schema    string   `json:"schema"`
	Object    string   `json:"object"`
	Columns   []string `json:"columns"`
	Privilege string   `json:"privilege"`
	Grantable bool     `json:"grantable"`
	// Denied is SQL Server's third verb, and false everywhere else.
	Denied bool `json:"denied"`
}

// AccountAttribute is one fact an account carries besides its password, as the editor draws it.
// No statement travels with it: the clause that sets one is the driver's.
type AccountAttribute struct {
	Name    string   `json:"name"`
	Label   string   `json:"label"`
	Kind    string   `json:"kind"`
	Choices []string `json:"choices"`
	Help    string   `json:"help"`
}

// PrivilegeSet is what may be granted at one level, in the engine's own words. A level missing from
// the list is a level this engine has not got, and the editor draws no tab for it.
type PrivilegeSet struct {
	Level string   `json:"level"`
	Names []string `json:"names"`
}

// AccountOptions is what the account editor fills its boxes and its privilege columns from — the
// arrangement DatabaseOptions has. An engine answers with nothing for a list it has no concept of.
type AccountOptions struct {
	Attributes []AccountAttribute `json:"attributes"`
	Privileges []PrivilegeSet     `json:"privileges"`
	Roles      []string           `json:"roles"`
	Hosts      []string           `json:"hosts"`
	Databases  []string           `json:"databases"`
}

// AccountDetail is one account read whole. `source` is the server's own words about it, and is
// empty on an engine that has none to give.
type AccountDetail struct {
	AccountRef
	Role       bool              `json:"role"`
	Attributes map[string]string `json:"attributes"`
	Grants     []Grant           `json:"grants"`
	Roles      []string          `json:"roles"`
	Source     []string          `json:"source"`
}

// AccountChangeInput is one change the editor asks for. Only the field belonging to the kind is
// read, and a kind this side does not know is refused rather than guessed at.
//
// `password` is the one field that never comes back: it goes to the server and into no preview, no
// log and no history.
type AccountChangeInput struct {
	Kind       string            `json:"kind"`
	Account    AccountRef        `json:"account"`
	Name       string            `json:"name"`
	Password   string            `json:"password"`
	Attributes map[string]string `json:"attributes"`
	Grant      Grant             `json:"grant"`
	Role       string            `json:"role"`
}

// AccountPreview is exactly what applying the changes will run, and whether the reader has to
// answer for it first. The hazard is a `domain` rule and the frontend receives its answer rather
// than deriving one — see domain.GrantHazard.
type AccountPreview struct {
	Statements []string `json:"statements"`
	Hazard     string   `json:"hazard"`
	Confirm    bool     `json:"confirm"`
}

// ProcessRef names one thing a server is doing. `serial` is Oracle's, where a session *is* the pair;
// `own` says the connection is one this app is reading on — see driver.ProcessRef.
type ProcessRef struct {
	ID     string `json:"id"`
	Serial string `json:"serial"`
	Own    bool   `json:"own"`
}

// ProcessList is one row per thing the server is doing, in the columns this engine's catalogue keeps —
// the arrangement AccountList has. `refs` runs parallel to `rows` and is what a row is acted on by, so
// nothing on the frontend reads an id back out of a column.
type ProcessList struct {
	Columns []TableColumn `json:"columns"`
	Rows    [][]*string   `json:"rows"`
	Refs    []ProcessRef  `json:"refs"`
}

// ProcessKillInput is one process and what is to be done to it. The action is a closed list checked
// here rather than in a driver, exactly as an account change's kind is.
type ProcessKillInput struct {
	Process ProcessRef `json:"process"`
	Action  string     `json:"action"`
}

// ProcessPreview is exactly what the kills will run, and whether the reader has to answer for it
// first. There is no Changes pane for a kill, so this is what the confirmation itself shows.
type ProcessPreview struct {
	Statements []string `json:"statements"`
	Hazard     string   `json:"hazard"`
	Confirm    bool     `json:"confirm"`
}

// ServerFacts is what a server says about itself, in whatever columns this engine keeps it in — the
// arrangement TableList and AccountList have.
type ServerFacts struct {
	Columns []TableColumn `json:"columns"`
	Rows    [][]*string   `json:"rows"`
}

// ServerMetric is one number a live server keeps about itself, named the way that engine names it and
// sorted into which of four questions a chart answers — see driver.Metric.
//
// `kind` is the one field the frontend cannot do without: a gauge is drawn as it stands and a counter
// has only been adding up since the server started, so what is drawn for one is the difference
// between two samples over the time between them.
type ServerMetric struct {
	Panel string  `json:"panel"`
	Key   string  `json:"key"`
	Label string  `json:"label"`
	Kind  string  `json:"kind"`
	Unit  string  `json:"unit"`
	Value float64 `json:"value"`
}

// ServerMetrics is one read of every number the four charts are drawn from, taken at one moment.
//
// `readAt` is stamped **here** rather than on the frontend, and it is what a rate is divided by: the
// interval between two samples is what turns a counter into a number per second, and a clock read
// after the answer had crossed the bridge would fold this app's own latency into the server's rate.
// It is milliseconds since the epoch, which is what a browser reads a time as.
type ServerMetrics struct {
	Metrics []ServerMetric `json:"metrics"`
	ReadAt  int64          `json:"readAt"`
}

// SlowQueryRef is what one row of a slow list is taken away by. `runnable` is the recorded statement
// written out as something that would run somewhere else — the engine's own doing, since entering a
// database is spelled four ways across these engines — and `complete` says it would run as it stands,
// which two of them cannot promise: they record only what they normalized.
type SlowQueryRef struct {
	Runnable string `json:"runnable"`
	Complete bool   `json:"complete"`
}

// SlowQueries is one row per statement the server recorded as slow, in the columns this engine's
// catalogue keeps. `refs` runs parallel to `rows`, so nothing on the frontend reads a statement back
// out of whichever column it landed in.
type SlowQueries struct {
	Columns []TableColumn  `json:"columns"`
	Rows    [][]*string    `json:"rows"`
	Refs    []SlowQueryRef `json:"refs"`
}

// ProfileFact is one thing this engine says about its own recording that no other engine has got.
type ProfileFact struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// ProfileConfig is how the recording is currently set, read from the server rather than remembered
// from the last change this app made. `ready` false with a `reason` is machinery that exists but has
// not been set up, which is a different answer from a list holding nothing.
type ProfileConfig struct {
	Enabled      bool          `json:"enabled"`
	ThresholdMs  int           `json:"thresholdMs"`
	Configurable bool          `json:"configurable"`
	Ready        bool          `json:"ready"`
	Reason       string        `json:"reason"`
	Detail       []ProfileFact `json:"detail"`
}

// ProfileChangeInput is one change to that configuration. The action is a closed list checked here
// rather than in a driver, exactly as a process kill's is.
type ProfileChangeInput struct {
	Action      string `json:"action"`
	ThresholdMs int    `json:"thresholdMs"`
}

// ProfilePreview is exactly what the changes will run, and whether the reader has to answer for it
// first — ProcessPreview's arrangement, and here too it is what the confirmation itself shows.
type ProfilePreview struct {
	Statements []string `json:"statements"`
	Hazard     string   `json:"hazard"`
	Confirm    bool     `json:"confirm"`
}

type QueryInput struct {
	Namespace
	RunID   string `json:"runId"`
	SQL     string `json:"sql"`
	MaxRows int    `json:"maxRows"`
	Explain bool   `json:"explain"`
	// Shorten keeps the long values on this side and sends the front of each — see values.go. It is
	// asked for, so a caller that knows nothing about it is always answered with whole values.
	Shorten bool `json:"shorten"`
	// Stream sends the rows as events while they are read — see EventRowsColumns — and the answer then
	// carries none of them. It needs a RunID, which is what the events are told apart by.
	Stream bool `json:"stream"`
}

// QueryResult carries both shapes of outcome: a statement that returns rows fills
// Columns, and one that does not leaves them empty and reports RowsAffected.
// The namespace and Table name the source the rows may be written back to, and are empty
// for a result the driver could not trace to a single table.
type QueryResult struct {
	Namespace
	Columns      []TableColumn `json:"columns"`
	Rows         [][]*string   `json:"rows"`
	RowsAffected int64         `json:"rowsAffected"`
	Truncated    bool          `json:"truncated"`
	ElapsedMs    int64         `json:"elapsedMs"`
	Table        string        `json:"table"`
	// Plan is filled only by a run that asked to be explained, and is null for every other. Explain
	// runs the statement like any other and asks about it as well, so the Rows above are the
	// statement's own and the plan is *about* that run rather than instead of it.
	Plan *QueryPlan `json:"plan"`
}

// PlanNode is one step of a plan. `depth` is how deep in the plan's tree it sits and the steps
// arrive in the order the tree reads, so the list is the whole tree — which is what the grid drawing
// it needs, a grid having rows and not branches.
type PlanNode struct {
	Type     string  `json:"type"`
	Detail   string  `json:"detail"`
	Depth    int     `json:"depth"`
	Rows     float64 `json:"rows"`
	Cost     float64 `json:"cost"`
	SelfCost float64 `json:"selfCost"`
}

// PlanFact is one thing the engine said about the plan as a whole, in its own wording. Pairs rather
// than fields because what a plan reports is the engine's own — see driver.PlanFact.
type PlanFact struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// QueryPlan is a plan in the forms the reader reads it in, and the first is the engine's own:
// `columns` and `rows` are what an EXPLAIN typed by hand answers with, and everything else is read
// out of that same answer. `costed` says the engine puts numbers on a step at all — a cost, and a row
// estimate — so a plan from an engine that does not is drawn without those columns rather than with
// columns of zeroes.
type QueryPlan struct {
	Columns []TableColumn `json:"columns"`
	Rows    [][]*string   `json:"rows"`
	Nodes   []PlanNode    `json:"nodes"`
	Summary []PlanFact    `json:"summary"`
	JSON    string        `json:"json"`
	Costed  bool          `json:"costed"`
}

// StatementOutcome is what one statement of a script did. `error` is the server's own wording
// and is empty for one that succeeded, so a script's messages read as the output panel does.
type StatementOutcome struct {
	SQL          string `json:"sql"`
	Rows         int    `json:"rows"`
	RowsAffected int64  `json:"rowsAffected"`
	ElapsedMs    int64  `json:"elapsedMs"`
	Error        string `json:"error"`
	ErrorCode    string `json:"errorCode"`
}

// ScriptResult is one Execute: what each statement did, and the rows of the last one that
// returned any — which is what the grid shows.
type ScriptResult struct {
	QueryResult
	Statements []StatementOutcome `json:"statements"`
	// Set is which streamed result set these columns are the header of, and zero for a run that
	// streamed none.
	Set int `json:"set"`

	// fetched is how many rows that set held, streamed or not.
	fetched int
}

// StatementReview is one statement of a script as the reviewer reads it, without running any of
// it. `start` and `end` are byte offsets into the script the editor holds, so a warning marks the
// statement that earned it rather than repeating it.
//
// `confirm` is the whole point of the shape: it is the *answer* to "does this have to be asked
// about here", worked out from the hazard and the connection's environment on the Go side, so the
// editor never re-derives a rule about what is dangerous — see domain.Environment.
type StatementReview struct {
	Start   int    `json:"start"`
	End     int    `json:"end"`
	SQL     string `json:"sql"`
	Keyword string `json:"keyword"`
	Hazard  string `json:"hazard"`
	Confirm bool   `json:"confirm"`
}

// ScriptProblem is something wrong with a script that could be proved without a server.
type ScriptProblem struct {
	Start   int    `json:"start"`
	End     int    `json:"end"`
	Message string `json:"message"`
}

// ScriptName is one name of a script and the table, or the column of a table, it stands for. Whether
// that exists is asked of the catalogue the editor already completes from, so no server is reached.
// `elsewhere` says a table the catalogue does not list is not thereby missing.
type ScriptName struct {
	Start     int    `json:"start"`
	End       int    `json:"end"`
	Namespace string `json:"namespace"`
	Table     string `json:"table"`
	Column    string `json:"column"`
	Elsewhere bool   `json:"elsewhere"`
}

// ScriptSpan is a stretch of a script, in byte offsets.
type ScriptSpan struct {
	Start int `json:"start"`
	End   int `json:"end"`
}

// ScriptLocal is an alias or a WITH name where it is declared, and every place it is used.
// `blocked` is why it cannot be renamed, and is empty where it can.
type ScriptLocal struct {
	Name    string       `json:"name"`
	Start   int          `json:"start"`
	End     int          `json:"end"`
	Uses    []ScriptSpan `json:"uses"`
	Blocked string       `json:"blocked"`
}

// ScriptEdit replaces a stretch of a script.
type ScriptEdit struct {
	Start int    `json:"start"`
	End   int    `json:"end"`
	Text  string `json:"text"`
}

// ScriptRename is the edits that rename a local name, or why there are none.
type ScriptRename struct {
	Edits   []ScriptEdit `json:"edits"`
	Refusal string       `json:"refusal"`
}

// ScriptTable is a table as a script names it, its namespace blank where the script says none.
type ScriptTable struct {
	Namespace string `json:"namespace"`
	Table     string `json:"table"`
}

// ScriptBareColumn is a column written without its table, and every table it could be one of — see
// driver.BareColumn. Which of them holds it is asked of the catalogue completion already has.
type ScriptBareColumn struct {
	Start     int           `json:"start"`
	End       int           `json:"end"`
	Column    string        `json:"column"`
	Tables    []ScriptTable `json:"tables"`
	Elsewhere bool          `json:"elsewhere"`
}

// ScriptReview is everything a script says about itself before anything runs it. `environment` is
// the connection's, so the editor can *say* which one it is about to run against without asking
// a second question.
type ScriptReview struct {
	Statements  []StatementReview  `json:"statements"`
	Problems    []ScriptProblem    `json:"problems"`
	Names       []ScriptName       `json:"names"`
	Locals      []ScriptLocal      `json:"locals"`
	Bare        []ScriptBareColumn `json:"bare"`
	Environment string             `json:"environment"`
}

// HistoryEntry is one Execute the reader asked for, as the History pane lists it. `ranAt` is epoch
// milliseconds — the clock the rest of the wire counts in — so the pane draws it in the reader's
// own time zone rather than in whatever one the log was written in.
type HistoryEntry struct {
	Namespace
	ProfileID    string `json:"profileId"`
	SQL          string `json:"sql"`
	Rows         int    `json:"rows"`
	RowsAffected int64  `json:"rowsAffected"`
	ElapsedMs    int64  `json:"elapsedMs"`
	ErrorCode    string `json:"errorCode"`
	Error        string `json:"error"`
	Runs         int    `json:"runs"`
	RanAt        int64  `json:"ranAt"`
}

// Snippet is one statement the reader has named, as the library lists it. It carries no connection
// and no namespace, unlike a HistoryEntry: a snippet is kept to be run in more than one place — see
// domain.Snippet. `engine` is blank for one offered everywhere.
type Snippet struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Body        string `json:"body"`
	Engine      string `json:"engine"`
}

// SnippetInput is a snippet on its way in. `previous` is the name it was known by, and is blank for
// one that is new — so a rename replaces the old entry in the same write rather than in a second call
// that could leave two behind; see domain.SaveSnippet.
type SnippetInput struct {
	Previous    string `json:"previous"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Body        string `json:"body"`
	Engine      string `json:"engine"`
}

func (s SnippetInput) toDomain() domain.Snippet {
	return domain.Snippet{
		Name:        s.Name,
		Description: s.Description,
		Body:        s.Body,
		Engine:      domain.Engine(s.Engine),
	}
}

// LogEntry is one statement the app has run, as the History Log lists it — one entry per *run*,
// where a HistoryEntry is one per statement. `ranAt` is epoch milliseconds, the clock the rest of
// the wire counts in, so the viewer draws it in the reader's own time zone.
//
// `connection` is the profile's name rather than its id, because a log is read long after the tab
// it was typed in has closed and an id names nothing to a person.
type LogEntry struct {
	Namespace
	Seq        int64  `json:"seq"`
	RanAt      int64  `json:"ranAt"`
	Connection string `json:"connection"`
	Engine     string `json:"engine"`
	SQL        string `json:"sql"`
	ElapsedMs  int64  `json:"elapsedMs"`
	Error      string `json:"error"`
}

// A comparison's four statuses, spelled on the wire exactly as compare.Status spells them. They
// are a string rather than a flag per kind because one word answers for a field, an index, a
// constraint and a row alike, and the grid draws one colour per word.
//
// `added` is on the right and not on the left; `removed` is the other way about.

// FieldDiff is one field of a structure comparison: whichever sides hold it, and what differs.
// `left` or `right` is null for a field the other side alone holds, which is what the blank
// opposite an added or a removed one is drawn from.
type FieldDiff struct {
	Name   string `json:"name"`
	Status string `json:"status"`
	// Differs names the facts that differ — `type`, `nullable`, `default`, `primary key` — so the
	// reader is told *which* fact changed rather than only that one did.
	Differs []string     `json:"differs"`
	Left    *TableColumn `json:"left"`
	Right   *TableColumn `json:"right"`
}

type IndexDiff struct {
	Name    string     `json:"name"`
	Status  string     `json:"status"`
	Differs []string   `json:"differs"`
	Left    *IndexInfo `json:"left"`
	Right   *IndexInfo `json:"right"`
}

type ForeignKeyDiff struct {
	Name    string          `json:"name"`
	Status  string          `json:"status"`
	Differs []string        `json:"differs"`
	Left    *ForeignKeyInfo `json:"left"`
	Right   *ForeignKeyInfo `json:"right"`
}

// StructureDiff is two tables' shapes lined up, one entry per thing either side holds and in the
// left's own reading order — so row *n* of the left pane and row *n* of the right pane are the
// same field, which is the whole of what makes two panes readable side by side.
type StructureDiff struct {
	Fields      []FieldDiff      `json:"fields"`
	Indexes     []IndexDiff      `json:"indexes"`
	ForeignKeys []ForeignKeyDiff `json:"foreignKeys"`
}

// RowDiff is one row of a data comparison. `left` and `right` hold one value per compared column,
// in the order DataDiff.columns names them, and one of the two is null for a row only the other
// side has.
type RowDiff struct {
	Status string    `json:"status"`
	Key    []string  `json:"key"`
	Left   []*string `json:"left"`
	Right  []*string `json:"right"`
	// Differs is one flag per compared column, true where the sides hold different values, and is
	// empty for a row only one side holds — there being nothing to have compared it against.
	Differs []bool `json:"differs"`
}

// DataDiff is two tables' rows lined up.
type DataDiff struct {
	// Key is the columns rows were matched on, and `keyDeclared` says they are the tables' own
	// primary key rather than the fallback. On the fallback a row is matched on the whole of
	// itself, so nothing can be `changed` — and the reader has to be told that rather than shown
	// "no changed rows" as though it meant there were none.
	Key         []string `json:"key"`
	KeyDeclared bool     `json:"keyDeclared"`
	// Columns is the columns both sides hold, in the left's order, and the only ones compared.
	// They arrive as the left's own columns rather than as names, because the grid draws a type.
	Columns []TableColumn `json:"columns"`
	// The columns one side holds alone, named rather than compared: a value with nothing opposite
	// it is a difference between two *shapes*, which the structure comparison is where to read.
	LeftOnly  []string  `json:"leftOnly"`
	RightOnly []string  `json:"rightOnly"`
	Rows      []RowDiff `json:"rows"`
	// What each side's read returned, and whether the table held more. A comparison is bounded on
	// purpose — see DefaultCompareRows — so it says which side it did not see the whole of.
	LeftRows       int  `json:"leftRows"`
	RightRows      int  `json:"rightRows"`
	LeftTruncated  bool `json:"leftTruncated"`
	RightTruncated bool `json:"rightTruncated"`
}

// TableChangeInput is one change to a table's shape as a migration declares it: `kind` says which
// of the seven it is and only the field belonging to that kind is read. `name` is what the change
// is addressed to — the column, index or constraint — and is empty for one that only adds.
//
// It is the *same* list for both halves of the round trip: PreviewTableChanges spells it and
// ApplyTableChanges runs it, so what the reader was shown and what happened cannot be two things.
type TableChangeInput struct {
	Kind      string          `json:"kind"`
	Name      string          `json:"name"`
	Column    ColumnInput     `json:"column"`
	Index     IndexInput      `json:"index"`
	Key       ForeignKeyInput `json:"key"`
	Partition PartitionInput  `json:"partition"`
}

// RowWriteInput is a batch of rows and what they are to do to a table — the data half of a
// migration, and the same shape an import already travels as. `mode` is a token from a closed
// list, and `keys` names the columns that identify a stored row, which every mode but an append
// needs: without one there is nothing to change or remove.
type RowWriteInput struct {
	Namespace
	Table   string      `json:"table"`
	Mode    string      `json:"mode"`
	Columns []string    `json:"columns"`
	Keys    []string    `json:"keys"`
	Rows    [][]*string `json:"rows"`
}

// CellEditInput is one cell of one row. `valueType` is what the value is to be written **as**, and is
// set only on an engine whose value carries a type the reader picks — see driver.CellEdit.
type CellEditInput struct {
	Namespace
	Table     string            `json:"table"`
	Column    string            `json:"column"`
	Value     *string           `json:"value"`
	Key       map[string]string `json:"key"`
	ValueType string            `json:"valueType"`
}

type RowValueInput struct {
	Column string  `json:"column"`
	Value  *string `json:"value"`
}

// RowInsertInput carries only the columns a new row filled in, so an untouched column takes
// the server's default rather than an explicit NULL. The values are a list rather than a map
// because Wails' binding generator cannot express a map of nullable values.
type RowInsertInput struct {
	Namespace
	Table  string          `json:"table"`
	Values []RowValueInput `json:"values"`
}

type RowDeleteInput struct {
	Namespace
	Table string            `json:"table"`
	Key   map[string]string `json:"key"`
}

func toProfileDTO(
	profile domain.ConnectionProfile,
	hasPassword, hasSSHSecret, hasProxySecret bool,
) Profile {
	return Profile{
		ID:          profile.ID,
		Name:        profile.Name,
		Engine:      string(profile.Engine),
		Environment: string(profile.Environment),
		Colour:      string(profile.Colour),
		Access:      string(profile.Access),
		MCP:         profile.MCP,
		Host:        profile.Host,
		Port:        profile.Port,
		User:        profile.User,
		Database:    profile.Database,
		Auth:        string(profile.Auth),
		Region:      profile.Region,
		TLS: TLSSettings{
			Mode:       string(profile.TLS.Mode),
			RootCert:   profile.TLS.RootCert,
			ClientCert: profile.TLS.ClientCert,
			ClientKey:  profile.TLS.ClientKey,
			ServerName: profile.TLS.ServerName,
		},
		SSH: SSHSettings{
			Enabled:       profile.SSH.Enabled,
			Host:          profile.SSH.Host,
			Port:          profile.SSH.Port,
			User:          profile.SSH.User,
			Auth:          string(profile.SSH.Auth),
			KeyPath:       profile.SSH.KeyPath,
			KnownHosts:    profile.SSH.KnownHosts,
			StrictHostKey: profile.SSH.StrictHostKey,
		},
		Proxy: ProxySettings{
			Enabled: profile.Proxy.Enabled,
			Kind:    string(profile.Proxy.Kind),
			Host:    profile.Proxy.Host,
			Port:    profile.Proxy.Port,
			User:    profile.Proxy.User,
		},
		SavePassword:   profile.SavePassword,
		HasPassword:    hasPassword,
		HasSSHSecret:   hasSSHSecret,
		HasProxySecret: hasProxySecret,
	}
}

func (n Namespace) toDriver() driver.Namespace {
	return driver.Namespace{Database: n.Database, Schema: n.Schema}
}

func toNamespaceDTO(ns driver.Namespace) Namespace {
	return Namespace{Database: ns.Database, Schema: ns.Schema}
}

func (in TablePageInput) toDriver() driver.TablePage {
	sort := make([]driver.TableSort, len(in.Sort))
	for i, key := range in.Sort {
		sort[i] = driver.TableSort{Column: key.Column, Descending: key.Descending}
	}

	return driver.TablePage{
		Namespace: in.Namespace.toDriver(),
		Table:     in.Table,
		Limit:     driverRows(in.Limit, DefaultPageSize),
		Offset:    max(in.Offset, 0),
		Sort:      sort,
		Filter:    in.Filter.toDriverGroup(),
		Whole:     in.Whole,
	}
}

func (in TableCriterionInput) toDriver() driver.TableCriterion {
	if in.Kind != criterionGroup {
		return driver.TableFilter{
			Column: in.Column,
			Op:     driver.TableFilterOp(in.Operator),
			Values: in.Values,
		}
	}

	children := make([]driver.TableCriterion, len(in.Children))
	for i, child := range in.Children {
		children[i] = child.toDriver()
	}

	return driver.TableGroup{
		Conjunction: driver.TableConjunction(in.Conjunction),
		Children:    children,
	}
}

// toDriverGroup reads the root of the tree, which is a group by construction — the frontend's own
// root is one. A node arriving as anything else is read as the group of nothing, which narrows
// nothing, exactly as a read that carried no filter at all does.
func (in TableCriterionInput) toDriverGroup() driver.TableGroup {
	group, _ := in.toDriver().(driver.TableGroup)
	return group
}

func (in QueryInput) toDriver() driver.Query {
	return driver.Query{
		Namespace: in.Namespace.toDriver(),
		SQL:       in.SQL,
		MaxRows:   driverRows(in.MaxRows, DefaultQueryRows),
		Explain:   in.Explain,
	}
}

// driverRows translates a wire row count into the driver's convention, where a non-positive
// limit reads everything. A typed count is passed through unclamped: a ceiling would be
// theatre next to an All option, and silently answering a different question than the one
// asked is worse than a slow grid.
func driverRows(rows, fallback int) int {
	switch {
	case rows == AllRows:
		return 0
	case rows <= 0:
		return fallback
	default:
		return rows
	}
}

func (in CellEditInput) toDriver() driver.CellEdit {
	return driver.CellEdit{
		Namespace: in.Namespace.toDriver(),
		Table:     in.Table,
		Column:    in.Column,
		Value:     in.Value,
		Key:       in.Key,
		ValueType: in.ValueType,
	}
}

func (in RowInsertInput) toDriver() driver.RowInsert {
	values := make(map[string]*string, len(in.Values))
	for _, value := range in.Values {
		values[value.Column] = value.Value
	}

	return driver.RowInsert{
		Namespace: in.Namespace.toDriver(),
		Table:     in.Table,
		Values:    values,
	}
}

func (in RowDeleteInput) toDriver() driver.RowDelete {
	return driver.RowDelete{
		Namespace: in.Namespace.toDriver(),
		Table:     in.Table,
		Key:       in.Key,
	}
}

func toTableRowsDTO(rows driver.TableRows, page driver.TablePage) TableRows {
	return TableRows{
		Columns:   toColumnDTOs(rows.Columns),
		Rows:      rows.Rows,
		Total:     rows.Total,
		Limit:     page.Limit,
		Offset:    page.Offset,
		Statement: rows.Statement,
	}
}

func toQueryResultDTO(result driver.QueryResult, elapsed time.Duration) QueryResult {
	rows := result.Rows
	if rows == nil {
		rows = [][]*string{}
	}

	return QueryResult{
		Namespace:    toNamespaceDTO(result.Namespace),
		Columns:      toColumnDTOs(result.Columns),
		Rows:         rows,
		RowsAffected: result.RowsAffected,
		Truncated:    result.Truncated,
		ElapsedMs:    elapsed.Milliseconds(),
		Table:        result.Table,
		Plan:         toPlanDTO(result.Plan),
	}
}

// toPlanDTO carries a plan across as it was read. A run that asked for no plan, or an engine that
// could not give one, has none — and the absence is the answer, not an empty plan.
func toPlanDTO(plan *driver.Plan) *QueryPlan {
	if plan == nil {
		return nil
	}

	nodes := make([]PlanNode, 0, len(plan.Nodes))
	for _, node := range plan.Nodes {
		nodes = append(nodes, PlanNode{
			Type:     node.Type,
			Detail:   node.Detail,
			Depth:    node.Depth,
			Rows:     node.Rows,
			Cost:     node.Cost,
			SelfCost: node.SelfCost,
		})
	}

	facts := make([]PlanFact, 0, len(plan.Summary))
	for _, fact := range plan.Summary {
		facts = append(facts, PlanFact{Label: fact.Label, Value: fact.Value})
	}

	return &QueryPlan{
		Columns: toColumnDTOs(plan.Columns),
		Rows:    plan.Rows,
		Nodes:   nodes,
		Summary: facts,
		JSON:    plan.JSON,
		Costed:  plan.Costed,
	}
}

// toReviewDTO pairs what a script will do with where it will do it, which is the one place the
// two meet: domain.Environment decides, and this carries the decision across the wire so the
// editor has a `confirm` to act on rather than a rule to re-implement.
func toRenameDTO(rename driver.LocalRename) ScriptRename {
	edits := make([]ScriptEdit, 0, len(rename.Edits))
	for _, edit := range rename.Edits {
		edits = append(edits, ScriptEdit(edit))
	}
	return ScriptRename{Edits: edits, Refusal: rename.Refusal}
}

func toReviewDTO(review driver.Review, environment domain.Environment) ScriptReview {
	statements := make([]StatementReview, 0, len(review.Statements))
	for _, statement := range review.Statements {
		statements = append(statements, StatementReview{
			Start:   statement.Start,
			End:     statement.End,
			SQL:     statement.SQL,
			Keyword: statement.Keyword,
			Hazard:  string(statement.Hazard),
			Confirm: environment.NeedsConfirmation(statement.Hazard),
		})
	}

	problems := make([]ScriptProblem, 0, len(review.Problems))
	for _, problem := range review.Problems {
		problems = append(problems, ScriptProblem{
			Start:   problem.Start,
			End:     problem.End,
			Message: problem.Message,
		})
	}

	names := make([]ScriptName, 0, len(review.Names))
	for _, name := range review.Names {
		names = append(names, ScriptName(name))
	}

	locals := make([]ScriptLocal, 0, len(review.Locals))
	for _, local := range review.Locals {
		uses := make([]ScriptSpan, 0, len(local.Uses))
		for _, use := range local.Uses {
			uses = append(uses, ScriptSpan(use))
		}
		locals = append(locals, ScriptLocal{
			Name: local.Name, Start: local.Start, End: local.End, Uses: uses, Blocked: local.Blocked,
		})
	}

	bare := make([]ScriptBareColumn, 0, len(review.Bare))
	for _, column := range review.Bare {
		tables := make([]ScriptTable, 0, len(column.Tables))
		for _, table := range column.Tables {
			tables = append(tables, ScriptTable(table))
		}
		bare = append(bare, ScriptBareColumn{
			Start: column.Start, End: column.End, Column: column.Column, Tables: tables,
			Elsewhere: column.Elsewhere,
		})
	}

	return ScriptReview{
		Statements:  statements,
		Problems:    problems,
		Names:       names,
		Locals:      locals,
		Bare:        bare,
		Environment: string(environment),
	}
}

func toHistoryDTOs(entries []domain.HistoryEntry) []HistoryEntry {
	out := make([]HistoryEntry, 0, len(entries))
	for _, entry := range entries {
		out = append(out, HistoryEntry{
			Namespace:    Namespace{Database: entry.Database, Schema: entry.Schema},
			ProfileID:    entry.ProfileID,
			SQL:          entry.SQL,
			Rows:         entry.Rows,
			RowsAffected: entry.RowsAffected,
			ElapsedMs:    entry.ElapsedMs,
			ErrorCode:    entry.ErrorCode,
			Error:        entry.Error,
			Runs:         entry.Runs,
			RanAt:        entry.RanAt.UnixMilli(),
		})
	}
	return out
}

func toSnippetDTOs(library []domain.Snippet) []Snippet {
	out := make([]Snippet, 0, len(library))
	for _, one := range library {
		out = append(out, Snippet{
			Name:        one.Name,
			Description: one.Description,
			Body:        one.Body,
			Engine:      string(one.Engine),
		})
	}
	return out
}

func toLogDTOs(entries []domain.LogEntry) []LogEntry {
	out := make([]LogEntry, 0, len(entries))
	for _, entry := range entries {
		out = append(out, LogEntry{
			Namespace:  Namespace{Database: entry.Database, Schema: entry.Schema},
			Seq:        entry.Seq,
			RanAt:      entry.RanAt.UnixMilli(),
			Connection: entry.Connection,
			Engine:     string(entry.Engine),
			SQL:        entry.SQL,
			ElapsedMs:  entry.ElapsedMs,
			Error:      entry.Error,
		})
	}
	return out
}

// toDriver reads a change the migration declared. A kind this side does not know is carried across
// as it stands: the driver spells nothing for it and the run refuses it, so one unknown word is
// answered in one place rather than guessed at in two.
func (in TableChangeInput) toDriver() driver.TableChange {
	return driver.TableChange{
		Kind:      driver.TableChangeKind(in.Kind),
		Name:      in.Name,
		Column:    in.Column.toDriver(),
		Index:     in.Index.toDriver(),
		Key:       in.Key.toDriver(),
		Partition: in.Partition.toDriver(),
	}
}

func (in PartitionInput) toDriver() driver.PartitionSpec {
	return driver.PartitionSpec{Name: in.Name, Bounds: in.Bounds}
}

func toDriverChanges(in []TableChangeInput) []driver.TableChange {
	changes := make([]driver.TableChange, 0, len(in))
	for _, change := range in {
		changes = append(changes, change.toDriver())
	}
	return changes
}

// toDriver fixes the batch this side rather than taking the caller's: a migration's rows are the
// ones it just showed, and how many a server will accept is a fact about the server.
func (in RowWriteInput) toDriver() driver.RowWrite {
	return driver.RowWrite{
		Mode:    driver.RowWriteMode(in.Mode),
		Columns: in.Columns,
		Keys:    in.Keys,
		Rows:    in.Rows,
		Batch:   MigrationBatch,
	}
}

func (in ColumnInput) toDriver() driver.ColumnSpec {
	return driver.ColumnSpec{
		Name:       in.Name,
		Type:       in.Type,
		Nullable:   in.Nullable,
		Default:    in.Default,
		PrimaryKey: in.PrimaryKey,
		Comment:    in.Comment,
	}
}

func (in DatabaseSpecInput) toDriver() driver.DatabaseSpec {
	return driver.DatabaseSpec{
		Name:             in.Name,
		FirstCollection:  in.FirstCollection,
		Owner:            in.Owner,
		Template:         in.Template,
		Encoding:         in.Encoding,
		Collation:        in.Collation,
		CType:            in.CType,
		Tablespace:       in.Tablespace,
		ConnectionLimit:  in.ConnectionLimit,
		AllowConnections: in.AllowConnections,
		IsTemplate:       in.IsTemplate,
		Comment:          in.Comment,
		Extensions:       in.Extensions,
	}
}

// toDatabaseOptionsDTO answers with an empty list rather than a null one for every list the engine
// has no such concept of. A nil slice crosses the wire as `null`, and the dialog narrows one list by
// another — so a list nobody filled has to arrive as a list nobody filled and not as an absence.
func toDatabaseOptionsDTO(source driver.DatabaseOptions) DatabaseOptions {
	return DatabaseOptions{
		Owners:      names(source.Owners),
		Templates:   names(source.Templates),
		Encodings:   names(source.Encodings),
		Collations:  names(source.Collations),
		Tablespaces: names(source.Tablespaces),
		Extensions:  names(source.Extensions),
	}
}

func (in AccountRef) toDriver() driver.AccountRef {
	return driver.AccountRef{Name: in.Name, Host: in.Host, Database: in.Database}
}

func toAccountRefDTO(ref driver.AccountRef) AccountRef {
	return AccountRef{Name: ref.Name, Host: ref.Host, Database: ref.Database}
}

func toAccountListDTO(list driver.AccountList) AccountList {
	refs := make([]AccountRef, 0, len(list.Refs))
	for _, ref := range list.Refs {
		refs = append(refs, toAccountRefDTO(ref))
	}
	return AccountList{
		Columns: toColumnDTOs(list.Columns),
		Rows:    gridRows(list.Rows),
		Refs:    refs,
	}
}

// gridRows keeps an empty list an empty list rather than a null, which is what a grid draws as
// "nothing here" instead of falling over. Every list that is the *engine's own columns* goes through
// it: an account list, a process list, and either half of a monitor.
func gridRows(rows [][]*string) [][]*string {
	if rows == nil {
		return [][]*string{}
	}
	return rows
}

func toAccountDetailDTO(detail driver.AccountDetail) AccountDetail {
	grants := make([]Grant, 0, len(detail.Grants))
	for _, grant := range detail.Grants {
		grants = append(grants, toGrantDTO(grant))
	}

	attributes := detail.Attributes
	if attributes == nil {
		attributes = map[string]string{}
	}

	return AccountDetail{
		AccountRef: toAccountRefDTO(detail.AccountRef),
		Role:       detail.Role,
		Attributes: attributes,
		Grants:     grants,
		Roles:      names(detail.Roles),
		Source:     names(detail.Source),
	}
}

func toGrantDTO(grant driver.Grant) Grant {
	return Grant{
		Level:     string(grant.Level),
		Database:  grant.Database,
		Schema:    grant.Schema,
		Object:    grant.Object,
		Columns:   names(grant.Columns),
		Privilege: grant.Privilege,
		Grantable: grant.Grantable,
		Denied:    grant.Denied,
	}
}

func (in Grant) toDriver() driver.Grant {
	return driver.Grant{
		Level:     driver.GrantLevel(in.Level),
		Namespace: driver.Namespace{Database: in.Database, Schema: in.Schema},
		Object:    in.Object,
		Columns:   in.Columns,
		Privilege: in.Privilege,
		Grantable: in.Grantable,
		Denied:    in.Denied,
	}
}

func toAccountOptionsDTO(options driver.AccountOptions) AccountOptions {
	attributes := make([]AccountAttribute, 0, len(options.Attributes))
	for _, attribute := range options.Attributes {
		attributes = append(attributes, AccountAttribute{
			Name:    attribute.Name,
			Label:   attribute.Label,
			Kind:    string(attribute.Kind),
			Choices: names(attribute.Choices),
			Help:    attribute.Help,
		})
	}

	privileges := make([]PrivilegeSet, 0, len(options.Privileges))
	for _, set := range options.Privileges {
		// A level the engine named but filled nothing in is a level with nothing to grant at it,
		// which is one tab of empty check boxes rather than a tab worth drawing.
		if len(set.Names) == 0 {
			continue
		}
		privileges = append(privileges, PrivilegeSet{
			Level: string(set.Level),
			Names: set.Names,
		})
	}

	return AccountOptions{
		Attributes: attributes,
		Privileges: privileges,
		Roles:      names(options.Roles),
		Hosts:      names(options.Hosts),
		Databases:  names(options.Databases),
	}
}

// accountChangeKinds is every change a bound method will accept. It is a closed list checked here
// rather than in a driver for the reason a SourceRef's kind is: a word that arrived off the wire as
// something else is answered as the kind it is not, before it reaches anything that spells a
// statement with it.
var accountChangeKinds = map[string]driver.AccountChangeKind{
	"createAccount": driver.ChangeCreateAccount,
	"alterAccount":  driver.ChangeAlterAccount,
	"renameAccount": driver.ChangeRenameAccount,
	"dropAccount":   driver.ChangeDropAccount,
	"grant":         driver.ChangeGrant,
	"revoke":        driver.ChangeRevoke,
	"deny":          driver.ChangeDeny,
	"grantRole":     driver.ChangeGrantRole,
	"revokeRole":    driver.ChangeRevokeRole,
}

// grantLevels is the same closed list for where a privilege lands. An empty level is a change that
// is not about a privilege at all, which is every kind but three.
var grantLevels = map[string]driver.GrantLevel{
	"":         "",
	"server":   driver.GrantServer,
	"database": driver.GrantDatabase,
	"schema":   driver.GrantSchema,
	"table":    driver.GrantTable,
	"column":   driver.GrantColumn,
	"routine":  driver.GrantRoutine,
}

func (in AccountChangeInput) toDriver() (driver.AccountChange, error) {
	kind, known := accountChangeKinds[in.Kind]
	if !known {
		return driver.AccountChange{}, domain.ValidationError{
			Field:   "kind",
			Message: "is not a change this app makes to an account",
		}
	}
	if _, known := grantLevels[in.Grant.Level]; !known {
		return driver.AccountChange{}, domain.ValidationError{
			Field:   "level",
			Message: "is not a level a privilege is granted at",
		}
	}

	attributes := in.Attributes
	if attributes == nil {
		attributes = map[string]string{}
	}

	return driver.AccountChange{
		Kind:       kind,
		Account:    in.Account.toDriver(),
		Name:       in.Name,
		Password:   in.Password,
		Attributes: attributes,
		Grant:      in.Grant.toDriver(),
		Role:       in.Role,
	}, nil
}

func toDriverAccountChanges(in []AccountChangeInput) ([]driver.AccountChange, error) {
	changes := make([]driver.AccountChange, 0, len(in))
	for _, one := range in {
		change, err := one.toDriver()
		if err != nil {
			return nil, err
		}
		changes = append(changes, change)
	}
	return changes, nil
}

// accountHazard is what the whole list of changes amounts to, which is the **worst** of them: a
// reader pressing Apply runs all of it, so a batch holding one grant of everything is answered for
// even where the twenty changes around it are ordinary.
func accountHazard(changes []driver.AccountChange) domain.Hazard {
	worst := domain.HazardNone
	for _, change := range changes {
		hazard := domain.GrantHazard(
			accountActions[change.Kind],
			grantScope(change.Grant),
			change.Grant.Privilege,
			change.Grant.Grantable,
		)
		if hazardRank[hazard] > hazardRank[worst] {
			worst = hazard
		}
	}
	return worst
}

// accountActions is the driver's nine kinds against the six a domain rule is written in. Two of
// them collapse: a role granted is a grant and a role revoked is a revoke, which is what they are.
var accountActions = map[driver.AccountChangeKind]domain.AccountAction{
	driver.ChangeCreateAccount: domain.AccountCreate,
	driver.ChangeAlterAccount:  domain.AccountAlter,
	driver.ChangeRenameAccount: domain.AccountRename,
	driver.ChangeDropAccount:   domain.AccountDrop,
	driver.ChangeGrant:         domain.AccountGrant,
	driver.ChangeRevoke:        domain.AccountRevoke,
	driver.ChangeDeny:          domain.AccountRevoke,
	driver.ChangeGrantRole:     domain.AccountGrant,
	driver.ChangeRevokeRole:    domain.AccountRevoke,
}

// hazardRank orders the four so the worst of a list can be found. It is here rather than on the
// domain type because it is a question only a *batch* asks, and nothing else in the app has one.
//
// **Unfiltered outranks destructive**, which is the one thing about this order worth explaining: it
// is not how much each class destroys, it is how much answering for it each class demands — and
// `domain.Environment.NeedsConfirmation` confirms an unfiltered change *everywhere* while a
// destructive one is confirmed on a guarded environment alone. Ranking them the other way round would
// let one row of a batch hide the very row the rule exists to stop: a grant of everything beside a
// drop, or this app's own connection beside somebody else's.
var hazardRank = map[domain.Hazard]int{
	domain.HazardNone:        0,
	domain.HazardWrite:       1,
	domain.HazardDestructive: 2,
	domain.HazardUnfiltered:  3,
}

// grantScope collapses the driver's six levels into the one distinction the rule turns on: a grant
// that named something, and a grant that named nothing and so named everything.
func grantScope(grant driver.Grant) domain.GrantScope {
	if grant.Level == driver.GrantServer || grant.Level == "" {
		return domain.GrantWhole
	}
	return domain.GrantScoped
}

func toProcessListDTO(list driver.ProcessList) ProcessList {
	refs := make([]ProcessRef, 0, len(list.Refs))
	for _, ref := range list.Refs {
		refs = append(refs, ProcessRef{ID: ref.ID, Serial: ref.Serial, Own: ref.Own})
	}
	return ProcessList{
		Columns: toColumnDTOs(list.Columns),
		Rows:    gridRows(list.Rows),
		Refs:    refs,
	}
}

func toServerFactsDTO(facts driver.ServerFacts) ServerFacts {
	return ServerFacts{
		Columns: toColumnDTOs(facts.Columns),
		Rows:    gridRows(facts.Rows),
	}
}

// toServerMetricsDTO is the four charts' numbers on their way to the frontend, with the moment they
// were read stamped on. The panels are put in their own order here rather than being trusted from an
// adapter's table, so the charts are drawn in one pass down the list.
func toServerMetricsDTO(metrics driver.ServerMetrics, readAt time.Time) ServerMetrics {
	sorted := driver.SortMetrics(metrics.Metrics)
	out := make([]ServerMetric, 0, len(sorted))
	for _, metric := range sorted {
		out = append(out, ServerMetric{
			Panel: string(metric.Panel),
			Key:   metric.Key,
			Label: metric.Label,
			Kind:  string(metric.Kind),
			Unit:  string(metric.Unit),
			Value: metric.Value,
		})
	}
	return ServerMetrics{Metrics: out, ReadAt: readAt.UnixMilli()}
}

// processActions is every action a bound method will accept, and it is the same closed list an account
// change's kind is checked against, for the same reason: a word that arrived off the wire as something
// else would otherwise reach the speller as an action it is not.
var processActions = map[string]domain.ProcessAction{
	"cancel": domain.ProcessCancel,
	"close":  domain.ProcessClose,
}

func (in ProcessKillInput) toDriver() (driver.ProcessKill, error) {
	action, known := processActions[in.Action]
	if !known {
		return driver.ProcessKill{}, domain.ValidationError{
			Field:   "action",
			Message: "is not something this app does to a process",
		}
	}

	return driver.ProcessKill{
		Process: driver.ProcessRef{
			ID:     in.Process.ID,
			Serial: in.Process.Serial,
			Own:    in.Process.Own,
		},
		Action: action,
	}, nil
}

func toDriverProcessKills(in []ProcessKillInput) ([]driver.ProcessKill, error) {
	kills := make([]driver.ProcessKill, 0, len(in))
	for _, one := range in {
		kill, err := one.toDriver()
		if err != nil {
			return nil, err
		}
		kills = append(kills, kill)
	}
	return kills, nil
}

// processHazard is what the whole list of kills amounts to, which is the **worst** of them — the
// arrangement accountHazard has, and for the same reason: a reader pressing the button ends all of
// them, so a batch holding this app's own connection is answered for even where the rows around it are
// somebody else's.
//
// `own` is the driver's own mark on the reference rather than anything derived here: which connection
// this session reads on is a fact only the adapter could know.
func processHazard(kills []driver.ProcessKill) domain.Hazard {
	worst := domain.HazardNone
	for _, kill := range kills {
		hazard := domain.ProcessHazard(kill.Action, kill.Process.Own)
		if hazardRank[hazard] > hazardRank[worst] {
			worst = hazard
		}
	}
	return worst
}

func toSlowQueriesDTO(list driver.SlowQueries) SlowQueries {
	refs := make([]SlowQueryRef, 0, len(list.Refs))
	for _, ref := range list.Refs {
		refs = append(refs, SlowQueryRef{Runnable: ref.Runnable, Complete: ref.Complete})
	}
	return SlowQueries{
		Columns: toColumnDTOs(list.Columns),
		Rows:    gridRows(list.Rows),
		Refs:    refs,
	}
}

func toProfileConfigDTO(config driver.ProfileConfig) ProfileConfig {
	detail := make([]ProfileFact, 0, len(config.Detail))
	for _, fact := range config.Detail {
		detail = append(detail, ProfileFact{Label: fact.Label, Value: fact.Value})
	}
	return ProfileConfig{
		Enabled:      config.Enabled,
		ThresholdMs:  config.ThresholdMs,
		Configurable: config.Configurable,
		Ready:        config.Ready,
		Reason:       config.Reason,
		Detail:       detail,
	}
}

// profileActions is every change a bound method will accept, and it is the same closed list a process
// kill's action is checked against, for the same reason.
var profileActions = map[string]domain.ProfileAction{
	"enable":  domain.ProfileEnable,
	"disable": domain.ProfileDisable,
	"reset":   domain.ProfileReset,
}

func (in ProfileChangeInput) toDriver() (driver.ProfileChange, error) {
	action, known := profileActions[in.Action]
	if !known {
		return driver.ProfileChange{}, domain.ValidationError{
			Field:   "action",
			Message: "is not something this app does to profiling",
		}
	}
	return driver.ProfileChange{Action: action, ThresholdMs: in.ThresholdMs}, nil
}

func toDriverProfileChanges(in []ProfileChangeInput) ([]driver.ProfileChange, error) {
	changes := make([]driver.ProfileChange, 0, len(in))
	for _, one := range in {
		change, err := one.toDriver()
		if err != nil {
			return nil, err
		}
		changes = append(changes, change)
	}
	return changes, nil
}

// profileHazard is what the whole list of changes amounts to, which is the **worst** of them — the
// arrangement processHazard has, and for the same reason: one press runs all of them, so a list
// holding a reset is answered for even where the change beside it is only a threshold.
func profileHazard(changes []driver.ProfileChange) domain.Hazard {
	worst := domain.HazardNone
	for _, change := range changes {
		hazard := domain.ProfileHazard(change.Action)
		if hazardRank[hazard] > hazardRank[worst] {
			worst = hazard
		}
	}
	return worst
}

func names(list []string) []string {
	if list == nil {
		return []string{}
	}
	return list
}

func (in TableSpecInput) toDriver() driver.TableSpec {
	columns := make([]driver.ColumnSpec, 0, len(in.Columns))
	for _, column := range in.Columns {
		columns = append(columns, column.toDriver())
	}

	return driver.TableSpec{
		Namespace: in.Namespace.toDriver(),
		Table:     in.Table,
		Columns:   columns,
	}
}

func toTableStructureDTO(source driver.TableStructure) TableStructure {
	indexes := make([]IndexInfo, 0, len(source.Indexes))
	for _, index := range source.Indexes {
		indexes = append(indexes, toIndexDTO(index))
	}

	keys := make([]ForeignKeyInfo, 0, len(source.ForeignKeys))
	for _, key := range source.ForeignKeys {
		keys = append(keys, toForeignKeyDTO(key))
	}

	pieces := make([]PartitionInfo, 0, len(source.Partitions))
	for _, piece := range source.Partitions {
		pieces = append(pieces, PartitionInfo{
			Name:       piece.Name,
			Method:     piece.Method,
			Expression: piece.Expression,
			Bounds:     piece.Bounds,
			Rows:       piece.Rows,
		})
	}

	return TableStructure{
		Columns:     toColumnDTOs(source.Columns),
		Indexes:     indexes,
		ForeignKeys: keys,
		Partitions:  pieces,
	}
}

func toIndexDTO(index driver.Index) IndexInfo {
	return IndexInfo{
		Name:    index.Name,
		Columns: index.Columns,
		Unique:  index.Unique,
		Primary: index.Primary,
		Method:  index.Method,
	}
}

func toForeignKeyDTO(key driver.ForeignKey) ForeignKeyInfo {
	return ForeignKeyInfo{
		Name:              key.Name,
		Columns:           key.Columns,
		ReferencedSchema:  key.ReferencedSchema,
		ReferencedTable:   key.ReferencedTable,
		ReferencedColumns: key.ReferencedColumns,
		OnUpdate:          key.OnUpdate,
		OnDelete:          key.OnDelete,
	}
}

// toStructureDiffDTO carries a shape comparison across as it was worked out. A side that has not
// got the thing arrives as `null` rather than as an empty object, because a field with no type is
// not the same fact as a field that is not there at all.
func toStructureDiffDTO(source compare.Structure) StructureDiff {
	fields := make([]FieldDiff, 0, len(source.Fields))
	for _, pair := range source.Fields {
		fields = append(fields, FieldDiff{
			Name:    pair.Name,
			Status:  string(pair.Status),
			Differs: names(pair.Differs),
			Left:    side(pair.Left, toColumnDTO),
			Right:   side(pair.Right, toColumnDTO),
		})
	}

	indexes := make([]IndexDiff, 0, len(source.Indexes))
	for _, pair := range source.Indexes {
		indexes = append(indexes, IndexDiff{
			Name:    pair.Name,
			Status:  string(pair.Status),
			Differs: names(pair.Differs),
			Left:    side(pair.Left, toIndexDTO),
			Right:   side(pair.Right, toIndexDTO),
		})
	}

	keys := make([]ForeignKeyDiff, 0, len(source.ForeignKeys))
	for _, pair := range source.ForeignKeys {
		keys = append(keys, ForeignKeyDiff{
			Name:    pair.Name,
			Status:  string(pair.Status),
			Differs: names(pair.Differs),
			Left:    side(pair.Left, toForeignKeyDTO),
			Right:   side(pair.Right, toForeignKeyDTO),
		})
	}

	return StructureDiff{Fields: fields, Indexes: indexes, ForeignKeys: keys}
}

// toDataDiffDTO carries a row comparison across, and takes the compared columns' own declarations
// from the side they were read in the order of — the left — so the grid drawing them has a type to
// draw and a key to mark.
func toDataDiffDTO(source compare.Data, left []driver.Column) DataDiff {
	columns := make([]TableColumn, 0, len(source.Columns))
	for _, name := range source.Columns {
		for _, column := range left {
			if column.Name == name {
				columns = append(columns, toColumnDTO(column))
				break
			}
		}
	}

	rows := make([]RowDiff, 0, len(source.Rows))
	for _, pair := range source.Rows {
		rows = append(rows, RowDiff{
			Status:  string(pair.Status),
			Key:     names(pair.Key),
			Left:    pair.Left,
			Right:   pair.Right,
			Differs: flags(pair.Differs),
		})
	}

	return DataDiff{
		Key:            names(source.Key.Columns),
		KeyDeclared:    source.Key.Declared,
		Columns:        columns,
		LeftOnly:       names(source.LeftOnly),
		RightOnly:      names(source.RightOnly),
		Rows:           rows,
		LeftRows:       source.LeftRows,
		RightRows:      source.RightRows,
		LeftTruncated:  source.LeftTruncated,
		RightTruncated: source.RightTruncated,
	}
}

// side carries one half of a comparison's pair across, and answers nil for the half that has not
// got the thing at all.
func side[From any, To any](source *From, to func(From) To) *To {
	if source == nil {
		return nil
	}
	converted := to(*source)
	return &converted
}

// flags is `names` for a list of booleans: a nil slice crosses the wire as `null`, and a caller
// indexing into what a row differs by has to find a list there.
func flags(list []bool) []bool {
	if list == nil {
		return []bool{}
	}
	return list
}

func (in IndexInput) toDriver() driver.IndexSpec {
	return driver.IndexSpec{
		Name:    in.Name,
		Columns: in.Columns,
		Unique:  in.Unique,
		Method:  in.Method,
	}
}

func (in ForeignKeyInput) toDriver() driver.ForeignKeySpec {
	return driver.ForeignKeySpec{
		Name:              in.Name,
		Columns:           in.Columns,
		ReferencedSchema:  in.ReferencedSchema,
		ReferencedTable:   in.ReferencedTable,
		ReferencedColumns: in.ReferencedColumns,
		OnUpdate:          in.OnUpdate,
		OnDelete:          in.OnDelete,
	}
}

// sourceKinds is the whole of what a definition may be about, and the map is what a kind off the
// wire is checked against: `Kind` reaches a DROP as the word naming the object, so a value nothing
// vouched for would be text on its way into a statement.
var sourceKinds = map[string]driver.SourceKind{
	string(driver.SourceView):             driver.SourceView,
	string(driver.SourceFunction):         driver.SourceFunction,
	string(driver.SourceProcedure):        driver.SourceProcedure,
	string(driver.SourceTrigger):          driver.SourceTrigger,
	string(driver.SourceMaterializedView): driver.SourceMaterializedView,
	string(driver.SourceSequence):         driver.SourceSequence,
	string(driver.SourceEvent):            driver.SourceEvent,
}

func (in SourceRef) toDriver() (driver.SourceRef, error) {
	kind, known := sourceKinds[in.Kind]
	if !known {
		return driver.SourceRef{}, domain.ValidationError{
			Field:   "kind",
			Message: "must be view, function, procedure or trigger",
		}
	}
	return driver.SourceRef{
		Kind:      kind,
		Name:      in.Name,
		Arguments: in.Arguments,
		Table:     in.Table,
	}, nil
}

// toDriver on a save reads its `replaces` the same way, except that a blank name is an object
// being declared rather than one being altered — and there is then no kind to check, nothing
// being dropped in front of the create.
func (in SourceSaveInput) toDriver() (driver.SourceSave, error) {
	if strings.TrimSpace(in.Replaces.Name) == "" {
		return driver.SourceSave{Definition: in.Definition}, nil
	}

	replaces, err := in.Replaces.toDriver()
	if err != nil {
		return driver.SourceSave{}, err
	}
	return driver.SourceSave{Replaces: replaces, Definition: in.Definition}, nil
}

// routineKinds is the whole of what a call may be about. A view has no arguments and a trigger is
// fired by a write rather than called, so a kind outside these two is refused before anything reads
// a parameter list or spells a `CALL` — the arrangement sourceKinds has, one question further on.
var routineKinds = map[driver.SourceKind]bool{
	driver.SourceFunction:  true,
	driver.SourceProcedure: true,
}

// paramModes is what a mode off the wire is checked against. It decides whether a value is written
// into the call or read back out of it, so a word nothing vouched for would decide neither.
var paramModes = map[string]driver.ParamMode{
	string(driver.ParamIn):    driver.ParamIn,
	string(driver.ParamOut):   driver.ParamOut,
	string(driver.ParamInOut): driver.ParamInOut,
}

// toRoutine reads a reference that has to name a routine rather than any declared object.
func (in SourceRef) toRoutine() (driver.SourceRef, error) {
	ref, err := in.toDriver()
	if err != nil {
		return driver.SourceRef{}, err
	}
	if !routineKinds[ref.Kind] {
		return driver.SourceRef{}, domain.ValidationError{
			Field:   "kind",
			Message: "must be function or procedure",
		}
	}
	return ref, nil
}

func (in RoutineCallInput) toDriver() (driver.RoutineCall, error) {
	ref, err := in.Routine.toRoutine()
	if err != nil {
		return driver.RoutineCall{}, err
	}

	args := make([]driver.RoutineArg, 0, len(in.Args))
	for _, arg := range in.Args {
		mode, known := paramModes[arg.Mode]
		if !known {
			return driver.RoutineCall{}, domain.ValidationError{
				Field:   "mode",
				Message: "must be in, out or inout",
			}
		}
		args = append(args, driver.RoutineArg{
			RoutineParam: driver.RoutineParam{Name: arg.Name, Mode: mode, Type: arg.Type},
			Value:        arg.Value,
		})
	}
	// Bounded like every other read: a routine is a program and may select a million rows.
	return driver.RoutineCall{SourceRef: ref, Args: args, MaxRows: DefaultQueryRows}, nil
}

func toRoutineParamDTOs(params []driver.RoutineParam) []RoutineParam {
	out := make([]RoutineParam, 0, len(params))
	for _, param := range params {
		out = append(out, RoutineParam{
			Name: param.Name,
			Mode: string(param.Mode),
			Type: param.Type,
		})
	}
	return out
}

func toSourceDTO(source driver.Source) Source {
	return Source{
		Kind:       string(source.Kind),
		Name:       source.Name,
		Arguments:  source.Arguments,
		Table:      source.Table,
		Definition: source.Definition,
	}
}

func toObjectsDTO(source driver.Objects) Objects {
	routines := make([]RoutineInfo, 0, len(source.Routines))
	for _, routine := range source.Routines {
		routines = append(routines, RoutineInfo{
			Name:      routine.Name,
			Procedure: routine.Procedure,
			Arguments: routine.Arguments,
		})
	}

	triggers := make([]TriggerInfo, 0, len(source.Triggers))
	for _, trigger := range source.Triggers {
		triggers = append(triggers, TriggerInfo{Name: trigger.Name, Table: trigger.Table})
	}

	return Objects{
		Tables:            source.Tables,
		Views:             source.Views,
		Routines:          routines,
		Triggers:          triggers,
		MaterializedViews: names(source.MaterializedViews),
		Sequences:         names(source.Sequences),
		Events:            names(source.Events),
		KeyCount:          source.KeyCount,
	}
}

func toTableListDTO(source driver.TableList) TableList {
	return TableList{Columns: toColumnDTOs(source.Columns), Rows: source.Rows}
}

func toTableSchemaDTOs(source []driver.TableSchema) []TableSchema {
	tables := make([]TableSchema, 0, len(source))
	for _, table := range source {
		tables = append(tables, TableSchema{Name: table.Name, Columns: table.Columns})
	}
	return tables
}

func toColumnDTOs(source []driver.Column) []TableColumn {
	columns := make([]TableColumn, 0, len(source))
	for _, column := range source {
		columns = append(columns, toColumnDTO(column))
	}
	return columns
}

func toColumnDTO(column driver.Column) TableColumn {
	return TableColumn{
		Name:       column.Name,
		Type:       column.Type,
		FullType:   column.FullType,
		Nullable:   column.Nullable,
		PrimaryKey: column.PrimaryKey,
		Default:    column.Default,
		Comment:    column.Comment,
	}
}

// toDomain fills in what the dialog may leave blank. An unnamed engine is MySQL, which is
// what a profile written before the second engine existed means, and the port then follows
// from the engine rather than from a constant. An unnamed authentication is a password, for the
// same reason: it is what every profile did before there was anything else to name.
func (in ProfileInput) toDomain() domain.ConnectionProfile {
	engine := domain.Engine(in.Engine)
	if engine == "" {
		engine = domain.EngineMySQL
	}

	port := in.Port
	if port == 0 {
		port = engine.DefaultPort()
	}

	tlsMode := domain.TLSMode(in.TLS.Mode)
	if tlsMode == "" {
		tlsMode = domain.TLSPreferred
	}

	auth := domain.AuthMethod(in.Auth)
	if auth == "" {
		auth = domain.AuthPassword
	}

	return domain.ConnectionProfile{
		ID:          in.ID,
		Name:        in.Name,
		Engine:      engine,
		Environment: domain.Environment(in.Environment),
		Colour:      domain.Colour(in.Colour),
		Access:      domain.Access(in.Access),
		MCP:         in.MCP,
		Host:        in.Host,
		Port:        port,
		User:        in.User,
		Database:    in.Database,
		Auth:        auth,
		Region:      in.Region,
		TLS: domain.TLSOptions{
			Mode:       tlsMode,
			RootCert:   in.TLS.RootCert,
			ClientCert: in.TLS.ClientCert,
			ClientKey:  in.TLS.ClientKey,
			ServerName: in.TLS.ServerName,
		},
		SSH:   in.SSH.toDomain(),
		Proxy: in.Proxy.toDomain(),
		// A minted password is not one there is anything to save: it lasts minutes, and one read
		// back out of the credential store later would only fail.
		SavePassword: in.SavePassword && !auth.Minted(),
	}
}

// toDomain fills in the bastion's own default port, and reads an unnamed authentication as a key,
// which is what an SSH tunnel is nearly always set up with.
func (in SSHSettings) toDomain() domain.SSHTunnel {
	port := in.Port
	if port == 0 {
		port = domain.DefaultSSHPort
	}

	auth := domain.SSHAuth(in.Auth)
	if auth == "" {
		auth = domain.SSHKey
	}

	return domain.SSHTunnel{
		Enabled:       in.Enabled,
		Host:          in.Host,
		Port:          port,
		User:          in.User,
		Auth:          auth,
		KeyPath:       in.KeyPath,
		KnownHosts:    in.KnownHosts,
		StrictHostKey: in.StrictHostKey,
	}
}

// toDomain fills in the proxy's own default port, which follows the *kind* rather than being one
// number: a SOCKS proxy is on 1080 and an HTTP one on 8080, and a single default would be wrong half
// the time. An unnamed kind is SOCKS5, which is what a database client is nearly always put behind.
func (in ProxySettings) toDomain() domain.ProxyOptions {
	kind := domain.ProxyKind(in.Kind)
	if kind == "" {
		kind = domain.ProxySOCKS5
	}

	port := in.Port
	if port == 0 {
		port = kind.DefaultPort()
	}

	return domain.ProxyOptions{
		Enabled: in.Enabled,
		Kind:    kind,
		Host:    in.Host,
		Port:    port,
		User:    in.User,
	}
}
