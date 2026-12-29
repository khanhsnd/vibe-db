package driver

import (
	"context"
	"net"

	"github.com/khanhsnd/vibe-db/internal/domain"
)

// ClientName is what this app calls itself to a server it dials, wherever the engine has somewhere
// to say it: MySQL's `program_name` connection attribute, PostgreSQL's `application_name` and
// MongoDB's `appName`. It is what a process list shows beside a connection — this app's own Server
// Monitor and somebody else's tool alike — so a reader looking at a busy server can tell which
// connections are this app's. It is the client's own word about itself, and nothing checks it.
const ClientName = "Vibe Db"

type Credentials struct {
	Password string
}

// Dialer opens the network connection a session is carried over. It is nil for a profile that
// reaches its server directly, and a tunnel's own dial for one that goes through a bastion —
// which is the whole reason neither adapter has ever heard of SSH: the tunnel is stood up above
// this layer and arrives as a function.
//
// It takes the address the *engine* asked for, resolved on the far side of whatever carries it,
// so a server bound to loopback on a bastion is still `127.0.0.1` in the profile.
type Dialer func(ctx context.Context, network, address string) (net.Conn, error)

type ServerInfo struct {
	Version string
}

type Column struct {
	Name       string
	Type       string
	FullType   string
	Nullable   bool
	PrimaryKey bool
	Default    *string
	// Comment is what somebody wrote about this column *on the server*, and is the one fact here
	// that no statement ever reads: it is documentation the catalogue keeps beside the column. It is
	// empty both for a column nobody has described and on an engine that has nowhere to keep one —
	// the two are the same to every reader — and what tells those engines apart is
	// `EngineInfo.hasColumnComments`.
	Comment string
}

// Namespace is where a table lives. MySQL has one level and fills Database alone;
// PostgreSQL has two and fills both, since a table is addressed by a schema inside the
// database the session is bound to.
type Namespace struct {
	Database string
	Schema   string
}

// TableSort orders a table read by one of its columns. A read carrying none leaves the primary
// key in force, which is what a page is cut from when the reader has chosen nothing.
type TableSort struct {
	Column     string
	Descending bool
}

// RowStream is how a read of every row is delivered while it runs, and watched while it is
// delivered. The two halves travel at different rates on purpose:
//
//   - Rows takes each batch as it fills, which is how a table too large to answer in one piece
//     is handed over — and how the read stays one batch of memory rather than a whole table.
//   - Counted says how far the read has got, on a clock rather than per batch. A batch fills on a
//     round number, so a count that moved only with one would step in thousands instead of
//     climbing, which is what a reader watching a long read is actually looking at.
//
// Columns, where it is set, is told the header before the first row under it. A document store's
// header is the fields its documents turn out to have, so it may be told again, longer: a column
// only ever joins at the end, and a row handed over before one did is short by it.
//
// All are called from the goroutine doing the scan, so whatever they do is time the read spends
// waiting. A read given no stream answers with its rows instead.
type RowStream struct {
	Columns func(columns []Column)
	Rows    func(batch [][]*string)
	Counted func(fetched int)
}

// ValueKeeper takes the values too long to be worth carrying to whoever asked for the rows, and
// answers with what the row is to hold instead. A driver that can hands each value over **as it is
// scanned**, so a page of long ones is never held whole; one that ignores it answers with whole
// values and the caller shortens them. Nil keeps every value as it is. See internal/longvalue.
type ValueKeeper interface {
	Keep(text string) string
}

// TableFilterOp is one comparison a filter makes, named by a fixed token rather than spelled
// as the operator itself: nothing a reader typed then reaches the statement as SQL, and an
// operator this side does not know is refused instead of pasted in.
type TableFilterOp string

const (
	FilterEqual        TableFilterOp = "eq"
	FilterNotEqual     TableFilterOp = "ne"
	FilterGreater      TableFilterOp = "gt"
	FilterGreaterEqual TableFilterOp = "ge"
	FilterLess         TableFilterOp = "lt"
	FilterLessEqual    TableFilterOp = "le"

	// The six text matches read the column as text whatever its own type is, so one condition
	// serves a name and a number alike, and a wildcard the reader typed is their own.
	FilterContains    TableFilterOp = "contains"
	FilterNotContains TableFilterOp = "notcontains"
	FilterBegins      TableFilterOp = "begins"
	FilterNotBegins   TableFilterOp = "notbegins"
	FilterEnds        TableFilterOp = "ends"
	FilterNotEnds     TableFilterOp = "notends"

	// The four that take no value at all. Empty is the empty string, which is a value a column
	// holds; Null is the absence of one, and the two are not the same question.
	FilterNull     TableFilterOp = "isnull"
	FilterNotNull  TableFilterOp = "notnull"
	FilterEmpty    TableFilterOp = "empty"
	FilterNotEmpty TableFilterOp = "notempty"

	// Between takes two values and the list operators take any number above none.
	FilterBetween    TableFilterOp = "between"
	FilterNotBetween TableFilterOp = "notbetween"
	FilterInList     TableFilterOp = "inlist"
	FilterNotInList  TableFilterOp = "notinlist"

	// The two the filter builder does not offer, because they are the shape of an engine that
	// matches text its own way rather than of a `WHERE`: Matches reads the value as a **pattern in
	// the engine's own notation** — a glob on a key space, which is the one narrowing a Redis server
	// will do — and ContainsFold is Contains with case folded away. An engine that has neither
	// refuses them like any other operator it does not know, and nothing writes them there: the
	// surface that does is the key space's own search bar.
	FilterMatches      TableFilterOp = "matches"
	FilterContainsFold TableFilterOp = "containsfold"
)

// TableConjunction joins the children of a group. There are two of them, and one this side does
// not know is refused rather than guessed at.
type TableConjunction string

const (
	ConjunctionAnd TableConjunction = "and"
	ConjunctionOr  TableConjunction = "or"
)

// TableCriterion is one node of the tree a table read is narrowed by: either a TableFilter on one
// column or a TableGroup of further nodes. A tree rather than a list because a reader who means
// `a AND (b OR c)` cannot say it in a list, and those parentheses are the whole point of a group.
type TableCriterion interface {
	criterion()
}

// TableFilter narrows a table read to the rows one column satisfies. Values is what the operator
// compares against, and how many it takes is the operator's own business: none for IS NULL, one
// for most, two for BETWEEN, and any number for IN.
type TableFilter struct {
	Column string
	Op     TableFilterOp
	Values []string
}

func (TableFilter) criterion() {}

// TableGroup is the parentheses: its children joined by one conjunction. A group of nothing
// narrows nothing, which is what an unfiltered read carries.
type TableGroup struct {
	Conjunction TableConjunction
	Children    []TableCriterion
}

func (TableGroup) criterion() {}

// TablePage is one window onto a table's rows. A Limit of zero or less reads every row and
// makes Offset meaningless, the same convention as Query.MaxRows.
type TablePage struct {
	Namespace
	Table string
	Limit int
	// Filter narrows the read, and narrows its total with it: a page is cut from the rows the
	// tree admits rather than from the table.
	Filter TableGroup
	Offset int
	// Sort orders the read, the first key deciding and the rest breaking its ties.
	Sort []TableSort
	// Stream, when set, takes the rows as they are read and the read then answers with none of
	// them. A page that leaves it nil is answered whole, which is what every bounded read is.
	Stream *RowStream
	// Keep, when set, takes the values too long for a row to carry — see ValueKeeper.
	Keep ValueKeeper
	// Whole asks for values as they *are* rather than for as much of one as a row can carry. It
	// means nothing on an engine that never samples a value, which is every engine but the key-value
	// one — a Redis container is drawn as its first fifty members precisely so that a page of a
	// hundred keys cannot be a million members (see `redis.sampled`).
	//
	// It is set by a read of **one** key that is going to be looked at whole, which is what the panel
	// under a key space is. A page never sets it: the bound is what makes the grid answerable, and
	// lifting it for a hundred rows at once would be lifting it for the reason it exists.
	Whole bool
}

// RowSearch is one table of a Find in Schema's *data* half: how many of its rows hold the reader's
// text in any of their columns. One table at a time, because that is what the answer is reported
// per — a search over a namespace is this asked once per table, and a table nobody may read is one
// row missing from the answer rather than the whole search failing.
//
// The other half of a search asks nothing of a driver: a field, an index and a constraint are names
// the catalogue reads already answer with, and matching one against the text is domain.TextMatch's.
type RowSearch struct {
	Namespace
	Table string
	Match domain.TextMatch
}

// RowMatches is what one table's data search found: how many of its rows hold the text, and the read
// that would return them.
//
// The two are spelled from **one condition**, which is the whole reason the statement is here rather
// than anywhere else: the number the reader is shown and the rows they open cannot be about different
// rows. It is the same arrangement TableRows.Statement has, and the same one a migration's preview has.
type RowMatches struct {
	Count     int64
	Statement string
}

// ColumnPick names the column a filter's value is picked from, rather than typed into. Limit caps
// the answer, because a column of a million rows is not a list anybody scrolls.
type ColumnPick struct {
	Namespace
	Table  string
	Column string
	Limit  int
}

// TableSchema is the completion-sized view of a table: names only, no types, because
// the editor needs every table of a database at once and nothing more.
type TableSchema struct {
	Name    string
	Columns []string
}

// Routine is one stored function or procedure. Arguments is the identity argument list, which
// is what PostgreSQL needs to tell two overloads of one name apart and what MySQL, whose
// routine names are unique, leaves empty.
//
// It is a *listing*, and what every statement about one is addressed by is a SourceRef built from
// it — which is the frontend's to build, the tree's row being where those facts are held.
type Routine struct {
	Name      string
	Procedure bool
	Arguments string
}

// Trigger is one trigger of a namespace, named beside the table it fires on. A trigger is the one
// declared object that is *about* another, so the table travels with the name everywhere the name
// goes: PostgreSQL will not drop one without being told which table it is on, and no engine will
// declare one without being told either.
type Trigger struct {
	Name  string
	Table string
}

// SourceKind is which of the declared objects a definition belongs to. It is one value rather than
// a flag beside a flag because they differ in exactly one word — the one that drops them — and a
// caller that has the kind has the word.
//
// The last three are the kinds only some engines have. They are here rather than in a machinery of
// their own because they are declared the same way the first four are — one statement, read back
// from the catalogue, edited as text and saved by being dropped and made again — and an engine that
// has not got one answers `domain.Unsupported` naming it, exactly as it does for a routine.
type SourceKind string

const (
	SourceView      SourceKind = "view"
	SourceFunction  SourceKind = "function"
	SourceProcedure SourceKind = "procedure"
	SourceTrigger   SourceKind = "trigger"
	// SourceMaterializedView is a view whose rows are *stored*, so it is refreshed rather than
	// recomputed — see Schema.RefreshMaterializedView. PostgreSQL and Oracle have one.
	SourceMaterializedView SourceKind = "materializedView"
	// SourceSequence is a number generator that belongs to the schema rather than to a column.
	// PostgreSQL, Oracle and SQL Server have one; MySQL's `AUTO_INCREMENT` is a column's own fact
	// and not an object, so that engine has none.
	SourceSequence SourceKind = "sequence"
	// SourceEvent is a statement the server runs on a schedule of its own. MySQL alone keeps one as
	// a declaration; every other scheduler here is a procedure called with arguments rather than an
	// object declared by a statement, which is not a thing this editor could put back.
	SourceEvent SourceKind = "event"
)

// Keyword is the word the engines name this kind of object by, and is total on purpose: a kind
// that arrived as something else is a view rather than text on its way into a statement. What
// refuses an unknown kind outright is the API layer, before it ever reaches here.
func (k SourceKind) Keyword() string {
	switch k {
	case SourceProcedure:
		return "PROCEDURE"
	case SourceFunction:
		return "FUNCTION"
	case SourceTrigger:
		return "TRIGGER"
	case SourceMaterializedView:
		return "MATERIALIZED VIEW"
	case SourceSequence:
		return "SEQUENCE"
	case SourceEvent:
		return "EVENT"
	default:
		return "VIEW"
	}
}

// SourceRef names one view, one routine or one trigger. The two fields beside the name are each
// one engine's way of saying which one: Arguments is PostgreSQL's overload discriminator, since
// two of its functions may share a name, and Table is the table a trigger fires on, since a
// trigger is declared and dropped *about* a table rather than on its own. Both are empty wherever
// the name already identifies the object.
type SourceRef struct {
	Kind      SourceKind
	Name      string
	Arguments string
	Table     string
}

// Source is one view or one routine as the statement that declares it: what a reader is shown,
// and — edited — what a save runs.
//
// The definition is the **server's own words** wherever the engine has them, for the reason
// CreateStatements is a read rather than a render: a declaration put back together out of a
// catalogue is only ever as complete as the catalogue's columns. Where an engine keeps the body
// alone — PostgreSQL and Oracle both answer for a view with its SELECT and nothing else — the
// adapter puts the CREATE in front of it, which is the driver's to spell like every other statement.
type Source struct {
	SourceRef
	Definition string
}

// SourceSave is a definition on its way back to a server. `Replaces` is what is there now, and a
// blank name in it means there is nothing there yet — which is the whole difference between
// declaring an object and altering one, a definition being replaced by being dropped and made again.
type SourceSave struct {
	Replaces   SourceRef
	Definition string
}

// ParamMode is what a routine does with one of its parameters: takes it, hands it back, or both.
// The list is closed and a mode this side does not know is refused rather than guessed at, exactly
// as a filter's operator is — a mode decides whether a value is written into the call or read out
// of it, and a word nothing vouched for would decide neither.
type ParamMode string

const (
	ParamIn    ParamMode = "in"
	ParamOut   ParamMode = "out"
	ParamInOut ParamMode = "inout"
)

// RoutineParam is one parameter a routine declares, as the catalogue keeps it. Type is the engine's
// own spelling — `int`, `varchar(50)`, `NUMBER` — and is what a reader is shown beside the box they
// fill in; it is also what an engine that has to **declare** a variable to receive an OUT parameter
// declares it as, and travels into that statement verbatim the way a column's type does.
//
// A function's *return* is not one of these. It is what the call answers with rather than something
// the reader fills in, and no engine's catalogue calls it a parameter with a name.
type RoutineParam struct {
	Name string
	Mode ParamMode
	Type string
}

// RoutineArg is one parameter with the value the reader gave it. A nil Value is `NULL` — the
// keyword and not the word — and is what every OUT parameter carries, there being nothing to give
// one.
//
// The value is written into the statement as a **string literal**, for the reason a filter's value
// is: every one of these engines reads one back into a parameter of any type, and one string is
// then both what runs and what the reader was shown. Nothing is bound, because a call that bound
// its arguments could not be previewed as the statement it is.
type RoutineArg struct {
	RoutineParam
	Value *string
}

// RoutineCall is one routine and the values its parameters take. The reference is the whole of what
// names one — PostgreSQL tells two functions apart by their arguments — exactly as a definition read
// is addressed.
type RoutineCall struct {
	SourceRef
	Args []RoutineArg
	// MaxRows caps what the call answers with, the same convention Query.MaxRows has: zero or less
	// reads every row. A routine is a program and may select a million of them, so the caller bounds
	// it exactly as it bounds every other read.
	MaxRows int
}

// Objects is everything a namespace holds that the tree draws a folder for. They are read
// together for the reason a table's shape is: expanding any one folder needs every folder's
// count, so one read answers all three.
type Objects struct {
	Tables   []string
	Views    []string
	Routines []Routine
	// Triggers is every trigger of the namespace rather than of one table, because that is the
	// level the catalogue answers at on all five engines and the level the tree draws a folder for.
	Triggers []Trigger
	// The three lists an engine may simply not have. Each is empty on an engine with no such object,
	// and the frontend draws no folder for one — see `EngineInfo.hasMaterializedViews`,
	// `hasSequences` and `hasEvents`, which is what keeps a folder that could only ever be empty off
	// the tree.
	MaterializedViews []string
	Sequences         []string
	Events            []string
	// KeyCount is how many keys the namespace holds, on an engine whose namespace is a key space.
	// It is what "how much is in here" means there — the lists above are one fixed table and say
	// nothing — and is zero on every engine that answers the question by being listed.
	KeyCount int64
}

// TableList is one row per table of a namespace: its name in the first column, then whatever
// else this engine's catalogue keeps about it. The columns are the engine's own, for the reason
// DatabaseOptions' lists are — no two engines keep the same facts about a table, and a column
// neither could fill would say nothing — so a size or a date is already spelled the way the
// server spells it. Only the first column is promised, being what the list is acted on by.
type TableList struct {
	Columns []Column
	Rows    [][]*string
}

// Index is one index of a table, the one behind the primary key included, because that is
// what the catalogue reports and what the tree lists.
type Index struct {
	Name    string
	Columns []string
	Unique  bool
	Primary bool
	Method  string
}

// ForeignKey is one referential constraint. The referenced table carries its own namespace
// part, since a key may point across a schema.
type ForeignKey struct {
	Name              string
	Columns           []string
	ReferencedSchema  string
	ReferencedTable   string
	ReferencedColumns []string
	OnUpdate          string
	OnDelete          string
}

// Partition is one piece a table's rows are stored in. It is part of a table's *shape* rather than
// an object of the schema, even on the engine where each piece is itself a table, because that is
// how a reader looks at one: a table is partitioned, and these are its partitions.
//
// Method and Expression are facts of the **table** and are repeated on every one of its partitions,
// because the catalogues answer for them that way and because a list of pieces that did not say what
// it was cut by would say very little. Bounds is the piece's own — what it holds, in the engine's
// own words: `VALUES LESS THAN (2027)`, `FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')`, a hash
// remainder. It travels verbatim into a statement for the reason a column's type does.
//
// Rows is what the server *estimates*, and is nil where it has no number rather than zero — the
// same bargain a table list's row count is.
type Partition struct {
	Name       string
	Method     string
	Expression string
	Bounds     string
	Rows       *int64
}

// PartitionSpec is a partition as the reader declares it. Bounds is their own text and reaches the
// statement verbatim, which is the honest shape for a clause whose grammar is different on every
// engine that has one and different again per partitioning method.
type PartitionSpec struct {
	Name   string
	Bounds string
}

// TableStructure is a table's shape rather than its rows: what the tree draws underneath it
// and what the designer shows.
type TableStructure struct {
	Columns     []Column
	Indexes     []Index
	ForeignKeys []ForeignKey
	// Partitions is empty both for a table that is not partitioned and on an engine that does not
	// partition at all, the two being the same to a reader looking at this table; what tells those
	// engines apart is `EngineInfo.hasPartitions`.
	Partitions []Partition
}

// ColumnSpec is a column as the user declares it, which is not what Column reports back.
// Type is the text the engine will parse — `varchar(255)`, `numeric(10,2)` — and Default is
// an expression rather than a value, so both travel into the statement verbatim: neither can
// be bound as an argument, because DDL takes no parameters.
type ColumnSpec struct {
	Name       string
	Type       string
	Nullable   bool
	Default    *string
	PrimaryKey bool
	// Comment is what the column is to be described as. It is a plain string rather than a pointer
	// because a designer sends the whole column every time: an empty one is a column with nothing
	// written about it, and setting it back to empty is what clears the description. It is quoted as
	// a **string literal** wherever it reaches a statement, DDL binding no arguments.
	Comment string
}

// TableSpec is a CREATE TABLE: a name and its columns, its primary key taken from whichever
// of them claim one.
type TableSpec struct {
	Namespace
	Table   string
	Columns []ColumnSpec
}

// IndexSpec is an index as the designer declares it. Method is the access method and reaches
// the statement verbatim, the way a column's type does; an empty one takes the engine's default.
type IndexSpec struct {
	Name    string
	Columns []string
	Unique  bool
	Method  string
}

// ForeignKeySpec is a referential constraint as the designer declares it. ReferencedSchema is
// whichever part of a namespace this engine qualifies a table by — a schema on PostgreSQL, a
// database on MySQL — and is empty for a table in the same namespace as the one holding the key.
type ForeignKeySpec struct {
	Name              string
	Columns           []string
	ReferencedSchema  string
	ReferencedTable   string
	ReferencedColumns []string
	OnUpdate          string
	OnDelete          string
}

// TableChangeKind is one thing that can be done to a table's shape. The list is closed and a kind
// this side does not know is refused rather than guessed at, exactly as a filter's operator is.
//
// There is no rename here, and no primary key. Both exist as methods on Schema and neither belongs
// in a *migration*: a rename cannot be told from a drop and an add by comparing two catalogues, and
// a primary key is a fact of the fields rather than a change of its own.
type TableChangeKind string

const (
	ChangeAddColumn        TableChangeKind = "addColumn"
	ChangeAlterColumn      TableChangeKind = "alterColumn"
	ChangeDropColumn       TableChangeKind = "dropColumn"
	ChangeCreateIndex      TableChangeKind = "createIndex"
	ChangeDropIndex        TableChangeKind = "dropIndex"
	ChangeCreateForeignKey TableChangeKind = "createForeignKey"
	ChangeDropForeignKey   TableChangeKind = "dropForeignKey"
	// The three that change how a table's rows are stored rather than what they are. Adding one is
	// the reader's own bounds clause; dropping one **takes its rows with it**, which is what makes it
	// a change worth a preview even more than the rest.
	ChangeAddPartition      TableChangeKind = "addPartition"
	ChangeDropPartition     TableChangeKind = "dropPartition"
	ChangeTruncatePartition TableChangeKind = "truncatePartition"
)

// TableChange is one change to a table's shape, in the form both spelling it and running it take.
// Name is what the change is addressed to — the column, index or constraint — and only the field
// belonging to the kind is read.
type TableChange struct {
	Kind      TableChangeKind
	Name      string
	Column    ColumnSpec
	Index     IndexSpec
	Key       ForeignKeySpec
	Partition PartitionSpec
}

// DatabaseSpec is a CREATE DATABASE as the dialog declares it. How much of it an engine reads
// is the engine's own business: MySQL knows only Encoding and Collation, PostgreSQL knows most of
// the rest, and MongoDB knows only the name and the collection.
type DatabaseSpec struct {
	Name string
	// FirstCollection is the collection a new database is made with, and is MongoDB's alone.
	// A document store has no CREATE DATABASE: a database exists exactly as long as it holds a
	// collection, so making one *is* making its first collection. Blank is a database the session
	// only remembers until it is given one, and never a collection invented on the reader's behalf.
	FirstCollection  string
	Owner            string
	Template         string
	Encoding         string
	Collation        string
	CType            string
	Tablespace       string
	ConnectionLimit  int
	AllowConnections bool
	IsTemplate       bool
	Comment          string
	Extensions       []string
}

// DatabaseStatement is one statement of a create and the database it has to run in. An empty
// In runs it wherever the session already is, which is the only place CREATE DATABASE can go —
// the database it makes cannot be connected to until it exists.
type DatabaseStatement struct {
	In  string
	SQL string
}

// DatabaseOptions is what the New Database dialog fills its lists from. An engine leaves empty
// whatever it has no such concept of.
type DatabaseOptions struct {
	Owners      []string
	Templates   []string
	Encodings   []string
	Collations  []string
	Tablespaces []string
	Extensions  []string
}

// TableRows is one window onto a table's rows. Statement is the read that produced them,
// spelled with its own bounds inline, so the reader can be shown exactly what ran.
type TableRows struct {
	Columns   []Column
	Rows      [][]*string
	Total     int64
	Statement string
}

type Query struct {
	Namespace
	SQL     string
	MaxRows int
	Explain bool
	// Stream, when set, takes the rows as they are read and the result then answers with none of
	// them. A driver whose reply arrives in one piece ignores it and answers whole.
	Stream *RowStream
	// Keep, when set, takes the values too long for a row to carry — see ValueKeeper.
	Keep ValueKeeper
}

// QueryResult carries its Namespace and Table only when its rows map one-to-one onto the
// rows of a single table; both stay empty for a result that cannot be written back.
type QueryResult struct {
	Namespace
	Columns      []Column
	Rows         [][]*string
	RowsAffected int64
	Truncated    bool
	Table        string
	// Plan is what the server said it would do, and is filled only for a Query that asked to be
	// explained. Explain runs the statement like any other and asks about it as well, so the Rows
	// above are the statement's own and the plan is *about* that run rather than instead of it.
	Plan *Plan
}

// PlanNode is one step of a plan. Depth is how deep in the plan's tree the step sits and the steps
// arrive in the order the tree reads, so a flat list is the whole tree — which is what the grid that
// draws it needs, a grid having rows and not branches.
type PlanNode struct {
	// Type is the engine's own name for the step: `Seq Scan`, `ref`, `IXSCAN`. It is never
	// translated, because a reader who knows their engine knows these words and a reader who does
	// not would search for them.
	Type string
	// Detail is what the step works on, in one line: the relation, the index, the condition.
	Detail   string
	Depth    int
	Rows     float64
	Cost     float64
	SelfCost float64
}

// PlanFact is one thing the engine said about the plan as a whole. A list of pairs rather than a
// struct of fields because what a plan reports is the engine's own: PostgreSQL prices a plan,
// MySQL prices a query block, and a document store prices nothing at all — a field for a fact one
// engine has not got would only be filled with a zero that reads as an answer.
type PlanFact struct {
	Label string
	Value string
}

// Plan is a plan in the forms it is read in, and the first of them is the engine's own: Columns and
// Rows are exactly what an `EXPLAIN` typed by hand answers with — MySQL's grid of access types,
// PostgreSQL's plan text, MongoDB's one document. Everything else here is read out of that same
// answer, and a reader who knows their engine wants the answer itself.
type Plan struct {
	Columns []Column
	Rows    [][]*string
	Nodes   []PlanNode
	Summary []PlanFact
	JSON    string
	// Costed says the engine puts numbers on a step at all — a cost, and the rows it expects the step
	// to produce. A document store does neither, so its plan is drawn without those columns rather
	// than with columns full of zeroes.
	Costed bool
}

type CellEdit struct {
	Namespace
	Table  string
	Column string
	Value  *string
	Key    map[string]string
	// ValueType is what the value is to be written **as**, on an engine where a value carries a type
	// the reader picks rather than a column declaring one. It travels with the value and never on its
	// own, because on such an engine the two cannot be written apart: a Redis key's type *is* what its
	// value is, so `hash` and `{"a":"1"}` are one fact and two writes of it would each be refused by
	// the half the other was going to supply. Empty means "whatever the value is already", which is
	// every edit on every other engine, and a driver with no such notion ignores it.
	ValueType string
}

// RowWriteMode is what a row arriving from outside does to the table it is written into. The list
// is closed and a mode this side does not know is refused rather than guessed at, exactly as a
// filter's operator is.
type RowWriteMode string

const (
	// WriteAppend adds every row. A row the table already holds is a failure the *server* reports,
	// which is the honest outcome: only it knows what a key collision is.
	WriteAppend RowWriteMode = "append"
	// WriteUpdate changes the rows the key names and adds none.
	WriteUpdate RowWriteMode = "update"
	// WriteUpsert changes the rows the key names and adds the ones it does not.
	WriteUpsert RowWriteMode = "upsert"
	// WriteSkip adds a row the key does not already name and leaves the ones it does alone.
	WriteSkip RowWriteMode = "skip"
	// WriteDelete removes the rows the key names, and reads no other column at all.
	WriteDelete RowWriteMode = "delete"
)

// RowWrite is a batch of rows and what they are to do to a table.
//
// Keys names the columns that identify a stored row, and every mode but Append needs them: without
// one there is nothing to change, skip or remove. Batch is how many rows one statement may carry,
// for the modes whose statement can carry more than one — it is the caller's number because only
// the caller knows what the server will accept, which on MySQL is `max_allowed_packet`.
type RowWrite struct {
	Mode    RowWriteMode
	Columns []string
	Keys    []string
	Rows    [][]*string
	Batch   int
}

// RowInsert carries only the columns a new row actually filled in, so a column left alone
// takes the server's own default instead of an explicit NULL.
type RowInsert struct {
	Namespace
	Table  string
	Values map[string]*string
}

// RowDelete names one stored row the way CellEdit does, by its primary key.
type RowDelete struct {
	Namespace
	Table string
	Key   map[string]string
}

// ReviewedStatement is one statement of a script as the reviewer reads it, without running any
// of it: where it sits in the text the reader is looking at, and what it is going to do. Start
// and End are byte offsets into the script, so a warning can point back at the statement that
// earned it rather than repeating it.
type ReviewedStatement struct {
	Start   int
	End     int
	SQL     string
	Keyword string
	Hazard  domain.Hazard
	// Reads says the reviewer can vouch that the statement only reads, which is what a read-only
	// connection asks rather than the absence of a Hazard: a statement no list knows is not a
	// write anybody warned about, and it is still not sent. See domain.Access.Refuses.
	Reads bool
}

// Problem is something wrong with a script that the lexer can *prove* without a server: a quote
// or a comment the text ends inside of, a parenthesis with no partner. It is deliberately not a
// parser — anything needing to know whether a type fits or a clause is in the right order is
// the server's answer to give, and guessing at it would cost the reader more than it saved.
type Problem struct {
	Start   int
	End     int
	Message string
}

// Review is what a script says about itself before anything runs it.
type Review struct {
	Statements []ReviewedStatement
	Problems   []Problem
	// Names is what the script's names stand for, and is empty for an engine whose statements name
	// no tables. It is a reading and not a verdict: whether one exists is the catalogue's to say.
	Names []NameRef
	// Locals is every name a statement makes for itself, and is empty where Names is.
	Locals []LocalName
	// Bare is every column written with no table in front of it, and is empty where Names is.
	Bare []BareColumn
}

// TableRef is a table as a script names it, Namespace being empty where the script says none.
type TableRef struct {
	Namespace string
	Table     string
}

// BareColumn is a column written without its table, and every table it could be one of. Those are all
// there are: a name that could also be anything else is not reported.
type BareColumn struct {
	Start  int
	End    int
	Column string
	Tables []TableRef
	// Elsewhere says a name none of them holds may still be something else to the engine.
	Elsewhere bool
}

// TextSpan is a stretch of a script, in byte offsets.
type TextSpan struct {
	Start int
	End   int
}

// LocalName is a name that exists only inside one statement — an alias, or a WITH query's — at the
// place that declares it, with every place it is used. A table read under its own name is one too:
// the FROM that names it is where `orders.total` leads back to.
type LocalName struct {
	Name  string
	Start int
	End   int
	Uses  []TextSpan
	// Blocked is why it cannot be renamed, or empty where it can.
	Blocked string
}

// TextEdit replaces a stretch of a script.
type TextEdit struct {
	Start int
	End   int
	Text  string
}

// LocalRename is the edits that rename a local name, or the sentence saying why there are none. A
// refusal is an answer and not a failure: nothing went wrong, and nothing was changed.
type LocalRename struct {
	Edits   []TextEdit
	Refusal string
}

// NameRef is one name of a script and the table, or the column of a table, it stands for. Start and
// End are byte offsets of the name alone, without whatever qualifies it.
type NameRef struct {
	Start int
	End   int
	// Namespace is what the table was qualified by, or empty for one read where the statement runs.
	Namespace string
	Table     string
	// Column is empty for a name that is the table's own.
	Column string
	// Elsewhere says the engine may find this table where no listing would show it, so that one not
	// listed is not thereby missing.
	Elsewhere bool
}

// Text is the half of an engine that is purely lexical: where a statement ends, how a script is
// laid out, and what each of its statements will do. It is the driver's for the reason splitting
// always was — a semicolon inside a `$body$` ends nothing on PostgreSQL and a backslash escapes a
// quote only on MySQL — and it is its own interface so `sqlkit.Dialect` can supply the whole of it.
type Text interface {
	// Split cuts a script into the statements it holds.
	Split(script string) []string
	// Format lays a script out: one clause to a line, keywords in upper case, and the statement
	// it was handed back unchanged in every respect a server would notice.
	Format(script string) string
	// Review reads what a script is going to do, and what is already wrong with it.
	Review(script string) Review
	// RenameLocal renames the local name at a byte offset, everywhere that one is used. It answers
	// with the edits and changes nothing itself, and an engine with no such names refuses.
	RenameLocal(script string, offset int, name string) LocalRename
}

type Driver interface {
	Engine() domain.Engine
	// Open dials the server. `dial` is nil for a direct connection and a tunnel's own dial for
	// one carried through a bastion; an adapter that cannot honour it must say so rather than
	// quietly connecting around it.
	Open(
		ctx context.Context,
		profile domain.ConnectionProfile,
		creds Credentials,
		dial Dialer,
	) (Session, error)
	// Text needs no connection, so it answers for the engine rather than for a session: a reader
	// lays out and is warned about a script whether or not anything is dialled.
	Text() Text
}

// Schema is the DDL half of a session: reading a table's shape and changing it. It is its own
// interface so an adapter can keep its schema work in its own file, and so `sqlkit.DDL` can
// supply the statements the two engines spell identically.
type Schema interface {
	TableStructure(ctx context.Context, ns Namespace, table string) (TableStructure, error)
	// CreateDatabaseSQL is exactly what CreateDatabase will run, in order, and is also what the
	// dialog previews: one method spells the statement, so what is shown and what runs cannot
	// drift apart.
	CreateDatabaseSQL(spec DatabaseSpec) []DatabaseStatement
	CreateDatabase(ctx context.Context, spec DatabaseSpec) error
	DropDatabase(ctx context.Context, name string) error
	// DropSchema drops one schema of a database — the level between a database and its tables
	// that PostgreSQL and SQL Server have. An engine without that level answers
	// domain.Unsupported, as one whose databases are fixed does for DropDatabase.
	DropSchema(ctx context.Context, ns Namespace) error
	// DatabaseOptions reads the lists a new database is declared from — roles, templates,
	// encodings. It sits with the DDL rather than with the catalogue reads because it exists
	// for CreateDatabase alone.
	DatabaseOptions(ctx context.Context) (DatabaseOptions, error)
	CreateTable(ctx context.Context, spec TableSpec) error
	RenameTable(ctx context.Context, ns Namespace, table, name string) error
	// DuplicateTable makes a second table shaped like the first, holding its rows only when
	// asked. What is copied is the table's own — its columns, their defaults and its indexes —
	// and never a foreign key: a constraint names two tables and neither engine copies one.
	DuplicateTable(ctx context.Context, ns Namespace, table, name string, withRows bool) error
	DropTable(ctx context.Context, ns Namespace, table string) error
	// TruncateTable drops every row at once; EmptyTable deletes them, which is the only one
	// of the two a table under a foreign key will accept.
	TruncateTable(ctx context.Context, ns Namespace, table string) error
	EmptyTable(ctx context.Context, ns Namespace, table string) error
	AddColumn(ctx context.Context, ns Namespace, table string, spec ColumnSpec) error
	AlterColumn(ctx context.Context, ns Namespace, table, column string, spec ColumnSpec) error
	RenameColumn(ctx context.Context, ns Namespace, table, column, name string) error
	DropColumn(ctx context.Context, ns Namespace, table, column string) error
	// SetPrimaryKey replaces whatever key the table has, and drops it outright for an empty
	// list. What the old key was called is the adapter's to find out, since only PostgreSQL
	// needs the name to drop it.
	SetPrimaryKey(ctx context.Context, ns Namespace, table string, columns []string) error
	// CreateIndex is the one statement of the four an engine spells its own way; the drop and
	// both halves of a foreign key are alike enough to be shared.
	CreateIndex(ctx context.Context, ns Namespace, table string, spec IndexSpec) error
	DropIndex(ctx context.Context, ns Namespace, table, index string) error
	CreateForeignKey(ctx context.Context, ns Namespace, table string, spec ForeignKeySpec) error
	DropForeignKey(ctx context.Context, ns Namespace, table, constraint string) error
	// The three partition changes, each beside its spelling in AlterStatements for the reason every
	// other change is: one list goes to the preview and to the run. An engine that partitions nothing
	// spells nothing and answers `domain.Unsupported` here.
	//
	// DropPartition removes the rows with the piece and TruncatePartition removes the rows alone —
	// the same difference DropTable and TruncateTable have, one level down.
	AddPartition(ctx context.Context, ns Namespace, table string, spec PartitionSpec) error
	DropPartition(ctx context.Context, ns Namespace, table, partition string) error
	TruncatePartition(ctx context.Context, ns Namespace, table, partition string) error
	// RefreshMaterializedView recomputes the rows a materialized view stores. It is the one thing
	// done to such a view that is not done to an ordinary one, and it is a *run* with no spelling
	// beside it because there is nothing to choose: a refresh is one statement with no options this
	// app offers. An engine with no materialized views answers `domain.Unsupported` naming it.
	RefreshMaterializedView(ctx context.Context, ns Namespace, name string) error
	// AlterStatements spells changes to a table's shape as the statements that would make them, in
	// the order they are given, and **runs none of them**. It is what a migration shows the reader
	// before anything happens, and it is the driver's for the reason every other statement is:
	// `MODIFY COLUMN` against one `ALTER COLUMN` per fact, an index that is an object of the schema
	// against one that belongs to its table, and a document store's `$set` are one intention spelled
	// four ways.
	//
	// It is spelling and not running, so it needs no connection and answers no error: a change this
	// engine has no concept of contributes **nothing** rather than failing, and the run of that same
	// change is where `domain.Unsupported` is raised. A migration that shows an empty script is a
	// migration with nothing to run.
	//
	// Every kind here has a run beside it on this same interface, and both go through one speller,
	// so what the reader was shown and what happens cannot drift apart.
	AlterStatements(ns Namespace, table string, changes []TableChange) []string
	// RowStatements spells rows as the statements that write them into a table the way the caller
	// asked: appended, merged on a key, or removed by one. It is the driver's for the reason every
	// other statement is — only it knows how this engine quotes a name and a string, and MySQL's
	// `ON DUPLICATE KEY`, PostgreSQL's `ON CONFLICT` and a document store's upsert are three
	// statements for one intention.
	//
	// One method rather than two, because a SQL export, the data half of a dump and an import are
	// the same question asked with different modes: an export is `WriteAppend` with a batch of one.
	RowStatements(ns Namespace, table string, write RowWrite) []string
	// CreateStatements spells an object as the statements that would make it again: the table and
	// its key, then its indexes, then its constraints. It is the structure half of a dump and
	// RowStatements is the data half, and it is the driver's for the same reason — only the
	// engine knows how it declares one.
	//
	// It is a *read* rather than a render because an engine that can answer for itself is asked
	// rather than described: a declaration put back together out of a catalogue is only ever as
	// complete as the catalogue's columns.
	CreateStatements(ctx context.Context, ns Namespace, table string) ([]string, error)
	// DropSource removes one view, routine or trigger. It takes the whole reference rather than a
	// name because on three of the four kinds the name alone does not identify one: two PostgreSQL
	// functions may share it and differ in arguments, and a trigger is dropped about its table.
	//
	// One method for all four because they differ in exactly one word, which the kind supplies —
	// the same reason `Dialect.DropSource` is one speller.
	DropSource(ctx context.Context, ns Namespace, ref SourceRef) error
	// Source reads one view or one routine as the statement that declares it. It is the read a
	// designer opens on, and it is the driver's for the reason every other declaration is: only
	// the engine knows where it keeps one, and four of the five will answer for themselves.
	//
	// An engine that has no such object says `domain.Unsupported` naming which, rather than
	// answering with an empty definition a save would then wipe the object out with.
	Source(ctx context.Context, ns Namespace, ref SourceRef) (Source, error)
	// SourceStatements spells saving a definition as the statements that would make it, and
	// **runs none of them** — the arrangement AlterStatements has, for the same reason: the
	// preview is what protects a reader from a save that drops an object before it makes it.
	//
	// The definition itself travels **verbatim**. It is one statement however many semicolons are
	// inside it, so a routine body needs no DELIMITER and nothing here re-lexes what the reader
	// typed; where it is not the whole statement is where the adapter's own read already said so.
	SourceStatements(ns Namespace, save SourceSave) []string
	// SaveSource runs exactly what SourceStatements showed, in that order, stopping at the first
	// failure. There is no transaction around it, which is why the preview has to be exact.
	SaveSource(ctx context.Context, ns Namespace, save SourceSave) error
	// RoutineParams reads what a routine takes, in the order it takes it. It is a catalogue read
	// like a table's shape — `information_schema.parameters`, `pg_proc`, `all_arguments` — and it is
	// the driver's for the same reason: only the engine knows where it keeps them, and what a
	// parameter's *mode* is called differs on every one of them.
	//
	// An engine with no stored routines answers `domain.Unsupported` naming it, rather than an empty
	// list a caller would read as "it takes nothing".
	RoutineParams(ctx context.Context, ns Namespace, ref SourceRef) ([]RoutineParam, error)
	// CallStatements spells running a routine as the statements that would run it, and **runs none
	// of them** — the arrangement AlterStatements, SourceStatements and AccountStatements have, and
	// here it is the whole of what the reader is shown before a routine touches their rows.
	//
	// It is spelling and not running, so it needs no connection and answers no error: a call this
	// engine has no grammar for spells **nothing**, and the run of that same call is where
	// `domain.Unsupported` is raised.
	CallStatements(ns Namespace, call RoutineCall) []string
	// CallRoutine runs exactly what CallStatements showed, in that order and **on one connection**,
	// answering with what the last of them gave back.
	//
	// One connection because on two of these engines the statements are not independent: a value an
	// OUT parameter hands back lives in a variable, and a variable is the connection's. That is the
	// same connection a definition is saved on (see `sqlkit.DDL.Pin`) and for a second reason as
	// well — an unqualified name inside a routine body resolves wherever the connection is.
	CallRoutine(ctx context.Context, ns Namespace, call RoutineCall) (QueryResult, error)
	// NewSource is the declaration a reader **starts from** when they are making one of these
	// rather than altering it: the shape of the statement with nothing in it yet. It is the
	// driver's for the reason every other statement is — a routine's body is grammar, and MySQL's
	// `BEGIN … END`, PostgreSQL's language-tagged string and Oracle's `IS` are one intention
	// spelled three ways.
	//
	// It takes the whole reference rather than a name because a trigger's skeleton addresses two
	// things: the trigger, and the table it fires on.
	//
	// It runs nothing and needs no connection. An engine with no such object answers with the
	// empty string, which is what the frontend reads as there being nothing to start.
	NewSource(ns Namespace, ref SourceRef) string
}

// AccountRef names one account on a server. The two fields beside the name are each one engine's
// way of saying which one, exactly as SourceRef's are:
//
//   - Host is MySQL's, where an account *is* the pair: `'app'@'10.%'` and `'app'@'localhost'` are two
//     accounts, with two passwords and two sets of grants, and a statement naming only the first part
//     addresses neither.
//   - Database is SQL Server's, where a **login** belongs to the server and a **user** belongs to a
//     database. The same name in two databases is two principals, and a login with no user in a
//     database can reach nothing inside it.
//
// Both are empty wherever the name already identifies the account, which is PostgreSQL, Oracle,
// MongoDB and Redis.
type AccountRef struct {
	Name     string
	Host     string
	Database string
}

// AccountList is one row per account of a server, with whatever else this engine's catalogue keeps
// about one. The columns are the engine's own, for the reason TableList's are — no two engines keep
// the same facts about an account, and a column neither could fill would say nothing — so a status
// or a date is already spelled the way the server spells it.
//
// Refs runs parallel to Rows and is what the list is *acted on* by. It is a field of its own rather
// than the first column read back, because an account is not always named by one column and nothing
// here is matched by position.
type AccountList struct {
	Columns []Column
	Rows    [][]*string
	Refs    []AccountRef
}

// GrantLevel is what a privilege is granted *on*. The list is closed and a level this side does not
// know is refused rather than guessed at, exactly as a filter's operator is.
//
// Not every engine has every level, and one it has not got is a level missing from its
// AccountOptions rather than a level that fails when it is used.
type GrantLevel string

const (
	// GrantServer is the whole server: MySQL's `*.*`, SQL Server's server permissions, an Oracle
	// system privilege. PostgreSQL has none — what it keeps at that level is an *attribute* of the
	// role rather than a privilege granted to it.
	GrantServer   GrantLevel = "server"
	GrantDatabase GrantLevel = "database"
	// GrantSchema is the level between a database and a table, and exists on the two engines whose
	// tree has one.
	GrantSchema GrantLevel = "schema"
	GrantTable  GrantLevel = "table"
	// GrantColumn is below a table, and is MySQL's and PostgreSQL's alone.
	GrantColumn  GrantLevel = "column"
	GrantRoutine GrantLevel = "routine"
)

// Grant is one privilege an account holds, at one level, on one object.
//
// **One privilege to a Grant**, never a list, which is what makes the difference between what a
// server holds and what a reader has drawn plain set arithmetic. Putting several back into one
// `GRANT a, b, c ON x TO y` is the speller's business and happens on the way out.
type Grant struct {
	Level GrantLevel
	Namespace
	// Object is the table, view or routine the privilege is on, and is empty above that level.
	Object string
	// Columns is the columns of it, on the two engines that grant below a table.
	Columns   []string
	Privilege string
	// Grantable says the account may pass this on — `WITH GRANT OPTION`, or `WITH ADMIN OPTION`
	// where the thing granted is a role or a system privilege.
	Grantable bool
	// Denied is SQL Server's third verb. A denial is not the absence of a grant: it outranks one
	// arriving through a role, which is the whole reason that engine has the word.
	Denied bool
}

// AttributeKind is how an account's attribute is drawn and typed — a tick, a number, a line of
// text, or one of a list. It decides the box and nothing else; what the clause looks like is the
// dialect's, and never leaves the driver.
type AttributeKind string

const (
	AttributeCheck  AttributeKind = "check"
	AttributeNumber AttributeKind = "number"
	AttributeText   AttributeKind = "text"
	AttributeChoice AttributeKind = "choice"
)

// AccountAttribute is one fact an account carries besides its password, as the editor draws it.
// It holds no statement: the clause that sets it is a flag on `sqlkit.Dialect`, for the reason
// nothing outside a driver ever spells one.
type AccountAttribute struct {
	Name    string
	Label   string
	Kind    AttributeKind
	Choices []string
	Help    string
}

// PrivilegeSet is what may be granted at one level. The names are the **engine's own words** and
// are never translated, for the reason a plan's step types are not: a reader who knows their engine
// knows these, and a reader who does not would search for them.
type PrivilegeSet struct {
	Level GrantLevel
	Names []string
}

// AccountOptions is what the account editor draws its boxes and its privilege columns from — the
// arrangement DatabaseOptions has, and filled the same way: a **read** wherever the server will
// answer for itself (MySQL's `SHOW PRIVILEGES`, Oracle's `system_privilege_map`, Redis's `ACL CAT`)
// and a fixed list where it will not.
//
// An engine leaves empty whatever it has no such concept of, and a level missing from Privileges is
// a level the editor draws no tab for.
type AccountOptions struct {
	Attributes []AccountAttribute
	Privileges []PrivilegeSet
	// Roles is what may be granted *to* an account, and is empty on an engine that has none.
	Roles []string
	// Hosts is the hosts this server already knows accounts at, for the box MySQL alone draws.
	Hosts []string
	// Databases and Schemas are what a grant may be addressed to, so the editor offers the ones
	// that are there rather than a box to mistype one into.
	Databases []string
}

// AccountDetail is one account read whole: what the server keeps about it, what it has been
// granted, the roles it is a member of, and the server's own words for all of it.
type AccountDetail struct {
	AccountRef
	// Role says this account is granted *to* others rather than logged in as — PostgreSQL's
	// NOLOGIN, a row of Oracle's `dba_roles`, a MySQL account with no authentication.
	Role bool
	// Attributes is what the account currently holds, keyed by the names AccountOptions declared.
	// A name the options never mentioned is a fact the editor draws nothing for.
	Attributes map[string]string
	Grants     []Grant
	Roles      []string
	// Source is what the server itself says about this account, verbatim — `SHOW GRANTS FOR`,
	// `ACL GETUSER`, the user document. It is a read rather than a render for the reason
	// CreateStatements and Source are: an account put back together out of a catalogue is only ever
	// as complete as the catalogue's columns, and a reader auditing one wants the server's answer.
	Source []string
}

// AccountChangeKind is one thing that can be done to an account. The list is closed and a kind this
// side does not know is refused rather than guessed at, exactly as a table change's is.
type AccountChangeKind string

const (
	ChangeCreateAccount AccountChangeKind = "createAccount"
	ChangeAlterAccount  AccountChangeKind = "alterAccount"
	ChangeRenameAccount AccountChangeKind = "renameAccount"
	ChangeDropAccount   AccountChangeKind = "dropAccount"
	ChangeGrant         AccountChangeKind = "grant"
	ChangeRevoke        AccountChangeKind = "revoke"
	// ChangeDeny is SQL Server's alone. An engine without the verb answers Unsupported naming it
	// rather than quietly revoking instead, the two meaning different things.
	ChangeDeny       AccountChangeKind = "deny"
	ChangeGrantRole  AccountChangeKind = "grantRole"
	ChangeRevokeRole AccountChangeKind = "revokeRole"
)

// AccountChange is one change to an account, in the form both spelling it and running it take —
// the arrangement TableChange has, and for the same reason: one list goes to the preview and to the
// run, so what the reader was shown and what happens cannot drift apart.
//
// Only the field belonging to the kind is read.
type AccountChange struct {
	Kind    AccountChangeKind
	Account AccountRef
	// Name is the rename's target.
	Name string
	// Password is what a create or an alter sets. It is the one field **never spelled into a
	// preview**: see Security.AccountStatements.
	Password string
	// Attributes is what the change sets, keyed by the names AccountOptions declared. An attribute
	// left out is one the change says nothing about rather than one it clears.
	Attributes map[string]string
	Grant      Grant
	Role       string
}

// Security is the third half of a session: who the server knows, and what each of them may do.
//
// It is its own interface for the reason Schema and Transaction are — an adapter keeps its account
// work in its own file, and `sqlkit.Auth` supplies the whole of the spelling for the five SQL
// engines. What differs between them is a **flag** on `sqlkit.Dialect`: whether an account carries a
// host, whether a login is a separate object from a user, which words a privilege is granted with,
// and whether the engine has a third verb. Never a second speller.
//
// An engine with no accounts at all answers `domain.Unsupported` naming it, and the frontend never
// draws the folder — see `EngineInfo.hasAccounts`.
type Security interface {
	// Accounts lists them, in the columns this engine's catalogue keeps — the arrangement TableList
	// has, for the same reason.
	Accounts(ctx context.Context) (AccountList, error)
	// Account reads one whole. An account that is no longer there answers
	// `domain.ErrUnknownAccount` rather than an empty detail, since a save built on one would then
	// spell a revoke of everything.
	Account(ctx context.Context, ref AccountRef) (AccountDetail, error)
	// AccountOptions reads the lists the editor is filled from. It sits here rather than with the
	// catalogue reads for the reason DatabaseOptions sits with the DDL: it exists for the editor
	// alone.
	AccountOptions(ctx context.Context) (AccountOptions, error)
	// AccountStatements spells changes as the statements that would make them, in the order they are
	// given, and **runs none of them** — the arrangement AlterStatements and SourceStatements have.
	//
	// It is spelling and not running, so it needs no connection and answers no error: a change this
	// engine has no concept of contributes **nothing** rather than failing, and the run of that same
	// change is where `domain.Unsupported` is raised.
	//
	// **A password is never in it.** This is what the reader is shown, what the History Log keeps and
	// what a history holds, and a password in any of the three is a password on a screen — so the
	// clause is spelled with a placeholder where the literal will go. It is the one thing here that
	// differs between the preview and the run, and it differs by a single argument to one speller:
	// see `sqlkit.Auth`, and the same arrangement dbtool makes for a program's command line.
	AccountStatements(changes []AccountChange) []string
	// ApplyAccountChanges runs exactly what AccountStatements showed, with the passwords in them, in
	// that order, **stopping at the first failure**. There is no transaction around it unless the
	// reader has opened one, which is why the preview has to be exact.
	ApplyAccountChanges(ctx context.Context, changes []AccountChange) error
}

// ProcessRef names one thing a server is doing. The two fields beside the id are each one engine's
// way of saying which one, exactly as SourceRef's and AccountRef's are:
//
//   - Serial is Oracle's, where a session **is** the pair `sid,serial#`: a sid is reused the moment
//     a session ends, and a statement naming one alone would end whoever came after it.
//   - Own says this is a connection **this app is reading on**, which is the one fact about a process
//     that is not the server's — see Monitor.Processes for what it costs to know and why it is not
//     quite "the only one of ours".
//
// The id is a string because it is one on a document store, where an operation on a sharded cluster
// is `shard0000:1234`. On the five SQL engines it is a number and is checked as one before it reaches
// a statement: DDL binds no arguments, so this is the one place a value off the wire would otherwise
// be pasted into SQL — see `sqlkit.Dialect.KillProcess`.
type ProcessRef struct {
	ID     string
	Serial string
	Own    bool
}

// ProcessList is one row per thing the server is doing, with whatever else this engine's catalogue
// keeps about one. The columns are the engine's own, for the reason TableList's and AccountList's
// are — no two engines report the same facts about a connection, and a column neither could fill
// would say nothing.
//
// Refs runs parallel to Rows and is what the list is *acted on* by, a field of its own rather than
// the first column read back, because nothing here is matched by position.
type ProcessList struct {
	Columns []Column
	Rows    [][]*string
	Refs    []ProcessRef
}

// ProcessKill is one process and what is to be done to it. It is the shape both spelling the kill
// and running it take — the arrangement TableChange and AccountChange have, and for the same reason:
// one list goes to the preview and to the run, so what the reader was shown and what happens cannot
// drift apart.
type ProcessKill struct {
	Process ProcessRef
	Action  domain.ProcessAction
}

// ServerFacts is what a server says about itself: one row per setting it was started with, or per
// number it has been counting. Both halves of a monitor answer with this, and the columns are the
// engine's own for the reason every other list's are — MySQL's status is a name and a value,
// PostgreSQL's settings carry a unit, a category and a description, and a column one of them could
// not fill would say nothing.
type ServerFacts struct {
	Columns []Column
	Rows    [][]*string
}

// Monitor is the fourth half of a session: what the server is doing **right now**, what it was
// started with, and the two statements that stop one of its processes.
//
// It is its own interface for the reason Schema, Security and Transaction are — an adapter keeps its
// monitoring in its own file, and `sqlkit.Watch` supplies the whole of the killing for the five SQL
// engines. What differs between them is a **flag** on `sqlkit.Dialect`: the statement that cancels,
// the statement that disconnects, and whether a process is named by two numbers. Never a second
// speller.
//
// An engine with no server to monitor answers `domain.Unsupported` naming it, and the frontend never
// draws the node — see `EngineInfo.hasMonitor`.
type Monitor interface {
	// Processes lists them, in the columns this engine's catalogue keeps.
	//
	// `Own` is marked from a second, scalar read — `CONNECTION_ID()`, `pg_backend_pid()`, `@@SPID`,
	// `CLIENT ID`, `whatsmyuri` — and it says "a connection of ours" rather than "the only one":
	// a session holds a small pool, and which of those connections answered this read is
	// `database/sql`'s business rather than anything this side chooses. Marking one is worth it
	// anyway, because the mistake it prevents is the one nothing else could catch.
	Processes(ctx context.Context) (ProcessList, error)
	// ProcessStatements spells the kills as the statements that would make them, in the order they
	// are given, and **runs none of them** — the arrangement AlterStatements, SourceStatements and
	// AccountStatements have, and here it is the whole of what a confirmation shows.
	//
	// It is spelling and not running, so it needs no connection and answers no error: an action this
	// engine has no statement for contributes **nothing** rather than failing, and the run of that
	// same kill is where `domain.Unsupported` is raised. A reference whose id is not a number spells
	// nothing for the same reason, and is refused by the run.
	ProcessStatements(kills []ProcessKill) []string
	// KillProcesses runs exactly what ProcessStatements showed, in that order, **stopping at the
	// first failure**.
	KillProcesses(ctx context.Context, kills []ProcessKill) error
	// ServerStatus is what the server has been counting since it started — `SHOW GLOBAL STATUS`,
	// `pg_stat_database`, `sys.dm_os_performance_counters`, `v$sysstat`, `serverStatus`, `INFO`.
	ServerStatus(ctx context.Context) (ServerFacts, error)
	// ServerVariables is what it was started *with* — `SHOW GLOBAL VARIABLES`, `pg_settings`,
	// `sys.configurations`, `v$parameter`, `getParameter`, `CONFIG GET`.
	//
	// It is a **read**. Setting one is a different statement on every engine and on two of them not a
	// statement at all — a file rewritten, or a restart — so a variable is changed where the reader
	// can see which server they are on: a query tab. See docs/features/monitor.md.
	ServerVariables(ctx context.Context) (ServerFacts, error)
	// ServerMetrics is the same servers read a fifth way: the handful of numbers behind those lists
	// that are worth **watching move**, sorted into the four questions a chart answers — who is
	// connected, how much data is moving, how much work is being asked for, and what that work moved.
	//
	// It is a read of its own rather than a filter over ServerStatus, because on three of these
	// engines the numbers are not in one place: PostgreSQL keeps its sessions in `pg_stat_activity`
	// and its counters in `pg_stat_database`, SQL Server keeps its bytes in `dm_io_virtual_file_stats`
	// and everything else in `dm_os_performance_counters`, and neither status pane holds a session
	// count at all. A reader watching a chart is watching one server, so this is **one** answer.
	//
	// The panels are fixed and the series are the engine's own — ProcessList's arrangement, and for
	// its reason. A counter this server's version does not keep is **left out**, never sent as a zero:
	// a flat line at nothing and a line the server will not draw are opposite answers.
	ServerMetrics(ctx context.Context) (ServerMetrics, error)
}

// SlowQueryRef is what one row of a slow list is *taken away* by, kept beside the row rather than
// read back out of whichever column it landed in — ProcessRef's arrangement, and for the same
// reason: nothing here is matched by position.
type SlowQueryRef struct {
	// Runnable is the recorded statement written out as something that would **run** somewhere else:
	// in another client, in a script, in a colleague's terminal. It is not the cell's text — that is
	// what the server wrote down, which on most of these engines is a fragment. What has to be added
	// around it is the engine's own knowledge and therefore the adapter's: the database has to be
	// entered before an unqualified name resolves, and the four SQL engines spell entering one four
	// different ways. Nothing outside a driver has ever spelled a statement and nothing starts here.
	//
	// It is empty for a row whose statement the server did not record, and for an engine that has
	// nothing to say — never a half-written line the reader would find out about from a server's
	// refusal.
	Runnable string
	// Complete says the statement would run **as it stands**. Two of these engines keep only what
	// they normalized — `WHERE id = $1`, `WHERE id = :1`, values already replaced, that being how
	// they group one statement's thousand runs into one row — so what is copied from them is a
	// statement the reader fills in first. It is the driver's own answer about the catalogue it
	// read: a frontend hunting for a `?` would call a placeholder inside a string literal a
	// normalized statement.
	Complete bool
}

// SlowQueries is what a server recorded about the statements that ran slowly, in the columns this
// engine's own catalogue keeps them in — ProcessList's arrangement, and for the reason it has one:
// MySQL records a start time and a lock time, PostgreSQL a call count and a mean, Redis a duration
// in microseconds and the arguments it was given, and a column none of them could fill would say
// nothing.
//
// Refs runs parallel to Rows, and holds the one thing a reader does with a row that is not reading
// it: take the statement somewhere it can be run.
type SlowQueries struct {
	Columns []Column
	Rows    [][]*string
	Refs    []SlowQueryRef
}

// ProfileFact is one thing an engine says about its own profiling that no other engine has got —
// where MySQL is writing the log, how many entries Redis will keep, which level MongoDB is at. A
// list of pairs rather than a struct of fields, for the reason PlanFact is one: a field for a fact
// one engine has not got would only be filled with a zero that reads as an answer.
type ProfileFact struct {
	Label string
	Value string
}

// ProfileConfig is how a server's recording of slow statements is currently set. Every field is
// **read** from the server rather than remembered from the last change this app made: another client
// may have moved it, and a switch drawn from what this app did last would be a switch that lies.
type ProfileConfig struct {
	// Enabled is whether the server is recording at all. On an engine that always records it is
	// true and cannot be made false — see Configurable.
	Enabled bool
	// ThresholdMs is how slow a statement has to be before the server writes it down. Zero on an
	// engine that has no such setting, and on one where the setting is not the reader's to move.
	ThresholdMs int
	// Configurable says this engine has a switch at all. SQL Server and Oracle keep these
	// statistics whether or not anybody asked, so there is nothing to turn on: a dialog for them
	// would be a dialog whose every control is dead.
	Configurable bool
	// Ready says a read would answer with something. It is false where the machinery exists but has
	// not been set up — a PostgreSQL server without the extension installed — and Reason is the
	// sentence the reader is shown instead of an empty pane. An empty list means "nothing has run
	// slowly", which is a different and much happier answer, so the two are never conflated.
	Ready  bool
	Reason string
	// Detail is what this engine says beyond the two settings above, and is drawn read-only.
	Detail []ProfileFact
}

// ProfileChange is one change to that configuration. It is the shape both spelling the change and
// running it take — ProcessKill's arrangement, and for the same reason: one list goes to the preview
// and to the run, so what the reader was shown and what happens cannot drift apart.
//
// ThresholdMs travels on every change and is read only by ProfileEnable, an engine being told "record
// anything slower than this" in one breath.
type ProfileChange struct {
	Action      domain.ProfileAction
	ThresholdMs int
}

// Profiler is the fifth half of a session: the statements this server has already run **slowly**,
// which is the half hour between what it is doing right now and what it has counted since it started.
//
// It is its own interface for the reason Monitor is, and it is arranged exactly like one: each read
// is the engine's own catalogue in the engine's own columns, and `sqlkit.Profile` spells and runs
// **every** change to the configuration there is. What differs between the five SQL engines is a
// flag on `sqlkit.Dialect` — where the slow statements are kept, what turns the recording on, what
// moves the threshold, what throws the recording away — never a second speller.
//
// An engine with no such recording answers `domain.Unsupported` naming it, and the frontend never
// draws the pane — see `EngineInfo.hasProfiler`.
type Profiler interface {
	// SlowQueries lists them, slowest first, in the columns this engine's catalogue keeps.
	//
	// The namespace is carried because two of these engines keep the recording per **database**
	// rather than per server: MongoDB's `system.profile` is a collection of one database, and a
	// SQL Server plan cache is filtered to the one being read. On the engines where it is a server
	// fact the namespace is ignored, exactly as a process list ignores it.
	SlowQueries(ctx context.Context, ns Namespace, limit int) (SlowQueries, error)
	// ProfileConfig is how the recording is currently set, read from the server.
	ProfileConfig(ctx context.Context, ns Namespace) (ProfileConfig, error)
	// ProfileStatements spells the changes as the statements that would make them, in the order they
	// are given, and **runs none of them** — ProcessStatements' arrangement, and here it is again the
	// whole of what a confirmation shows.
	//
	// It is spelling and not running, so it needs no connection and answers no error: a change this
	// engine has no statement for contributes **nothing** rather than failing, and the run of that
	// same change is where `domain.Unsupported` is raised.
	ProfileStatements(changes []ProfileChange) []string
	// ApplyProfileChanges runs exactly what ProfileStatements showed, in that order, **stopping at
	// the first failure**.
	ApplyProfileChanges(ctx context.Context, ns Namespace, changes []ProfileChange) error
}

// Transaction is the manual half of a session's writing: the reader decides when what they have
// done becomes true, instead of every statement being true the moment it runs.
//
// It is a fact of the **connection** and therefore of the whole session, which is the only honest
// way to model it: uncommitted rows exist on one connection and nowhere else, so a grid that read
// them off a second one would show the reader a table that does not yet exist. While one is open
// every statement of the session runs inside it — its reads, its writes and its schema changes
// alike — and `sqlkit.Txn` is what supplies the whole of this for the five SQL engines.
//
// An engine with no such notion answers `domain.Unsupported` naming it, and the frontend never
// offers the button — see `EngineInfo.hasTransactions`.
type Transaction interface {
	// Begin opens one, in the namespace the reader is looking at, and refuses where one is already
	// open: `domain.ErrTransactionActive`.
	Begin(ctx context.Context, ns Namespace) error
	// Commit and Rollback both end it and both refuse where none is open
	// (`domain.ErrNoTransaction`). Either way the connection goes back to the pool, so the session
	// is autocommitting again the moment one of them returns — including when it returns a failure,
	// a transaction the server has thrown out not being one this side may keep holding.
	Commit(ctx context.Context) error
	Rollback(ctx context.Context) error
	// InTransaction is what the button draws itself from. It asks no server anything: whether this
	// session is holding a transaction open is this side's own fact.
	InTransaction() bool
}

type Session interface {
	Schema
	Security
	Monitor
	Profiler
	Transaction

	Ping(ctx context.Context) error
	ServerInfo(ctx context.Context) (ServerInfo, error)
	Databases(ctx context.Context) ([]string, error)
	// Schemas lists the level below a database, and returns nothing for an engine that has
	// none. It is read lazily, one database at a time, because PostgreSQL can only see the
	// schemas of a database something is connected to.
	Schemas(ctx context.Context, database string) ([]string, error)
	Objects(ctx context.Context, ns Namespace) (Objects, error)
	// TableList is the same tables Objects names, with what the catalogue keeps about each of
	// them. It is a read of its own rather than part of Objects because the tree needs the names
	// the moment a folder opens, and the numbers behind them are worth a second query.
	TableList(ctx context.Context, ns Namespace) (TableList, error)
	TableSchemas(ctx context.Context, ns Namespace) ([]TableSchema, error)
	TableRows(ctx context.Context, page TablePage) (TableRows, error)
	// ColumnValues lists the values one column actually holds, for a reader picking a filter's
	// value rather than typing it. Deduplicated, ordered and capped, and without NULL — that is
	// what the IS NULL operator is for.
	ColumnValues(ctx context.Context, pick ColumnPick) ([]string, error)
	// MatchingRows counts the rows of one table that hold the reader's text in any column, and spells
	// the read that would return them. It is the driver's for the reason every other read is: which
	// rows hold a piece of text is a *statement*, and every column of any type is read as text to
	// answer it — a search for `36` finds the number as readily as the name.
	MatchingRows(ctx context.Context, search RowSearch) (RowMatches, error)
	UpdateCell(ctx context.Context, edit CellEdit) error
	InsertRow(ctx context.Context, insert RowInsert) error
	DeleteRow(ctx context.Context, removal RowDelete) error
	Query(ctx context.Context, query Query) (QueryResult, error)
	Close() error
}

type Registry struct {
	drivers map[domain.Engine]Driver
}

func NewRegistry(drivers ...Driver) *Registry {
	r := &Registry{drivers: make(map[domain.Engine]Driver, len(drivers))}
	for _, d := range drivers {
		r.drivers[d.Engine()] = d
	}
	return r
}

func (r *Registry) For(engine domain.Engine) (Driver, error) {
	d, ok := r.drivers[engine]
	if !ok {
		return nil, domain.ValidationError{Field: "engine", Message: "is not supported"}
	}
	return d, nil
}
