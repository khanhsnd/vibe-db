package sqlkit

import (
	"slices"
	"strings"

	"github.com/khanhsnd/vibe-db/internal/driver"
)

// Names reads which table or column each name of a script stands for: that `o` is `orders`, and so
// that `o.total` is a column of it. It knows no catalogue and so says nothing about whether either
// exists — that is asked of what the app has already read, by whoever holds it.
//
// **It is silent wherever it is not certain.** It is not a grammar of five engines and does not
// pretend to be: a name is reported only where the tokens around it can mean one thing, and a clause
// this does not know, a name bound twice, a temporary table or a statement after one that changed
// what there is to name, all come back as nothing. A name missed costs the reader a hint; a name
// accused wrongly costs them their trust in every other one.
func (d Dialect) Names(script string) []driver.NameRef {
	names, _, _ := d.readNames(script)
	return names
}

// readNames reads every statement whose names can be read, and answers with what the catalogue can
// be asked about beside the readings themselves, which is where the names a statement makes for
// itself are kept.
func (d Dialect) readNames(script string) ([]driver.NameRef, []driver.BareColumn, []*nameReader) {
	found := []driver.NameRef{}
	bare := []driver.BareColumn{}
	readers := []*nameReader{}
	redefined := false

	for _, span := range d.Spans(script) {
		tokens := []Token{}
		whole := true
		for _, one := range d.Lex(script[span.Start:span.End]) {
			if _, runs := executableComment(one.Text); one.Unterminated || (one.Kind == TokenComment && runs) {
				whole = false
			}
			if one.Kind != TokenComment {
				one.Start, one.End = one.Start+span.Start, one.End+span.Start
				tokens = append(tokens, one)
			}
		}

		// What follows a CREATE, a USE or a SELECT … INTO names things the catalogue has not got yet,
		// or reads them somewhere else, so nothing after one can be judged. An alias still can: it is
		// the statement's own, whatever it stands for.
		redefined = redefined || redefines(tokens)
		if !whole || !readsRows[LeadingKeyword(script[span.Start:span.End])] {
			continue
		}

		reader := newNameReader(d, tokens)
		names := reader.read()
		readers = append(readers, reader)
		if !redefined {
			found = append(found, names...)
			bare = append(bare, reader.bareColumns()...)
		}
	}
	return found, bare, readers
}

func wordSet(words string) map[string]bool {
	set := map[string]bool{}
	for _, word := range strings.Fields(words) {
		set[word] = true
	}
	return set
}

var (
	// readsRows is every statement whose names are read. Anything else is left alone.
	readsRows = wordSet("select with insert replace update delete")

	// settled is every other statement that leaves what there is to name as it was. One that is on
	// neither list is taken to have changed it.
	settled = wordSet("explain analyze show commit rollback begin start savepoint truncate")

	// redefining is every word that, anywhere in a statement, says it may do the same — SQL Server
	// needs no semicolon, so a CREATE can sit in the middle of what reads as one SELECT.
	redefining = wordSet("create alter drop rename use declare exec execute call")

	// clauseWords is every word that ends a table's name rather than being its alias.
	clauseWords = wordSet(`as on using where group order having limit offset fetch for join inner left
		right full cross natural straight_join outer lateral apply union intersect except minus window
		set values value select returning with partition use force ignore tablesample pivot unpivot
		qualify connect start default when then output option sample index not indexed lock procedure
		and or into from end else begin if while return go update delete insert merge overriding`)

	// notTables is every word that cannot open a table's name where one is expected.
	notTables = wordSet(`select with values table unnest where on set from join as using group order
		inner left right full cross natural`)

	// listEnds is every word a comma after which no longer separates two tables.
	listEnds = wordSet(`where group order having limit offset fetch for union intersect except minus
		window values returning qualify connect start output option duplicate conflict lock procedure`)

	setOperators = wordSet("union intersect except minus")
	setFollows   = wordSet("select all distinct values with table")

	// queryLeads is what the body of a WITH query can start with.
	queryLeads = wordSet("select with values table insert update delete merge")

	insertFollows = wordSet("values value select with default set overriding output table")
)

func redefines(tokens []Token) bool {
	for at, one := range tokens {
		if one.Kind != TokenWord || (at > 0 && tokens[at-1].Text == ".") {
			continue
		}
		word := strings.ToLower(one.Text)
		if at == 0 && !readsRows[word] && !settled[word] {
			return true
		}
		if redefining[word] || (word == "into" && !inserts(tokens[:at])) {
			return true
		}
	}
	return false
}

// inserts says an INTO is an INSERT's own, however many modifiers stand between the two, and not
// the one that makes a table or fills a variable out of a SELECT.
func inserts(before []Token) bool {
	for at := len(before) - 1; at >= max(0, len(before)-4); at-- {
		if word := strings.ToLower(before[at].Text); word == "insert" || word == "replace" {
			return true
		}
	}
	return false
}

// nameSource is one thing a statement reads rows from, under the name its columns are reached by.
// One whose table is empty is a subquery, a function or anything else whose columns are not known.
type nameSource struct {
	name      string
	namespace string
	table     string
	aliased   bool
	// token is where the name was written, and local the token that declared it — an alias's own, a
	// CTE's for one read by its own name, and -1 for a table's own name.
	token, local int
	// at is the table's own reference, so that one found to be an alias after all can be taken back.
	at int
}

// nameScope is what one query can name, and the query around it, which a correlated one reaches.
type nameScope struct {
	parent  *nameScope
	sources []nameSource
	// opaque says something in it was not understood, so a name not found in it proves nothing.
	opaque bool
	// outer is the scope a bare name looks in next. It is the parent, except for a query in a FROM or
	// a WITH, which cannot see what stands beside it.
	outer *nameScope
	// partial says it reads from something with no name, whose columns are not known.
	partial bool
}

// nameFrame is where a pair of parentheses has got to.
type nameFrame struct {
	scope *nameScope
	first string
	// reads says a FROM here is a clause and not half of `extract(year FROM …)`.
	reads bool
	// listing says a comma here separates two tables, and joining that a JOIN may follow.
	listing, joining bool
	// updates says a SET here assigns to this statement's table, and setting that it has begun.
	updates, setting bool
	// selecting says a value here may be followed by its alias, quiet that no bare name is read, and
	// ordering after united that one may be the name of an output of the whole UNION.
	selecting, quiet, ordering, united bool
}

type columnUse struct {
	scope     *nameScope
	namespace string
	source    string
	name      Token
}

// nameUse is a name written where only something the statement reads from can stand.
type nameUse struct {
	scope *nameScope
	token int
}

type nameReader struct {
	d       Dialect
	tokens  []Token
	closers map[int]int
	// within is the parenthesis each token is directly inside of, or -1.
	within []int
	// ctes is every name the statement gives a query of its own, and where it does.
	ctes      map[string][]cteName
	recursive bool
	uses      []nameUse
	// locals is every name the statement declares for itself, by the token that does, and settled is
	// every token whose meaning is known.
	locals  map[int]*localName
	settled map[int]bool
	// groups is every parenthesis around a join rather than around a query.
	groups  map[int]bool
	scopes  []*nameScope
	tables  []driver.NameRef
	dropped map[int]bool
	columns []columnUse
	// bares is every name standing where a column would with no table in front of it, and declared
	// every name the statement gives something of its own. See columns.go.
	bares    []bareUse
	declared map[string]bool
	isolated map[int]bool
	reshaped bool
}

func newNameReader(d Dialect, tokens []Token) *nameReader {
	r := &nameReader{
		d: d, tokens: tokens, closers: map[int]int{}, ctes: map[string][]cteName{},
		within: make([]int, len(tokens)), recursive: d.ImplicitRecursion,
		locals: map[int]*localName{}, settled: map[int]bool{},
		groups: map[int]bool{}, dropped: map[int]bool{}, isolated: map[int]bool{},
	}

	open := []int{}
	for at, one := range tokens {
		r.within[at] = -1
		if len(open) > 0 {
			r.within[at] = open[len(open)-1]
		}
		r.recursive = r.recursive || r.word(at) == "recursive"
		r.reshaped = r.reshaped || reshapes[r.word(at)]

		switch {
		case one.Kind != TokenPunct:
		case one.Text == "(":
			open = append(open, at)
		case one.Text == ")" && len(open) > 0:
			r.closers[open[len(open)-1]] = at
			open = open[:len(open)-1]
		}
	}

	// `name AS (`, `name (a, b) AS (` and `name AS NOT MATERIALIZED (`. A window is spelled the same
	// way and is taken for one too, which costs nothing.
	for at := range tokens {
		if !r.isName(at) {
			continue
		}
		next := at + 1
		closer, listed := r.closers[next]
		if listed {
			next = closer + 1
		}
		if r.word(next) != "as" {
			continue
		}
		next++
		for r.word(next) == "not" || r.word(next) == "materialized" {
			next++
		}
		// `f(1) AS (id int)` gives a function's columns their types, and names no query.
		if r.punct(next, "(") && (!listed || r.punct(next+1, "(") || queryLeads[r.word(next+1)]) {
			body, closed := r.closers[next]
			if !closed {
				body = len(tokens)
			}
			r.ctes[r.name(at)] = append(r.ctes[r.name(at)], cteName{token: at, body: body})
			r.declare(at, false)
			r.isolated[next] = true
		}
	}
	r.declared = r.declaredNames()
	return r
}

func (r *nameReader) punct(at int, text string) bool {
	return at >= 0 && at < len(r.tokens) && r.tokens[at].Kind == TokenPunct && r.tokens[at].Text == text
}

// word is the unquoted word at a position in lower case, or nothing.
func (r *nameReader) word(at int) string {
	if at < 0 || at >= len(r.tokens) || r.tokens[at].Kind != TokenWord {
		return ""
	}
	return strings.ToLower(r.tokens[at].Text)
}

func (r *nameReader) isName(at int) bool {
	return at >= 0 && at < len(r.tokens) &&
		(r.tokens[at].Kind == TokenWord || r.tokens[at].Kind == TokenIdent)
}

// name is how two names are compared inside a statement: without their quotes and without regard to
// case, which is looser than some of these engines and so only ever errs towards silence.
func (r *nameReader) name(at int) string {
	return strings.ToLower(r.d.UnquoteIdent(r.tokens[at].Text))
}

// path reads `a`, `a.b` or longer from a position and answers its parts and where it ends.
func (r *nameReader) path(at int) (parts []int, end int, ok bool) {
	if !r.isName(at) {
		return nil, at, false
	}
	parts = append(parts, at)
	at++
	for r.punct(at, ".") {
		if !r.isName(at + 1) {
			return parts, at, false
		}
		parts = append(parts, at+1)
		at += 2
	}
	return parts, at, true
}

func (r *nameReader) scope(parent *nameScope) *nameScope {
	made := &nameScope{parent: parent, outer: parent}
	r.scopes = append(r.scopes, made)
	return made
}

func (r *nameReader) read() []driver.NameRef {
	frames := []*nameFrame{{scope: r.scope(nil)}}

	for at := 0; at < len(r.tokens); {
		f := frames[len(frames)-1]

		switch {
		case r.punct(at, "("):
			if r.groups[at] {
				frames = append(frames, &nameFrame{scope: f.scope, first: "(", reads: true, listing: true, joining: true})
				at = r.source(f.scope, at+1)
				continue
			}
			frames = append(frames, r.enter(f, at))
		case r.punct(at, ")"):
			if len(frames) > 1 {
				frames = frames[:len(frames)-1]
			}
		case r.punct(at, ","):
			if f.listing {
				at = r.source(f.scope, at+1)
				continue
			}
			if f.setting {
				r.assigned(f.scope, at+1)
			}
		case r.isName(at):
			at = r.step(f, at)
			continue
		}
		at++
	}
	return r.resolve()
}

// step reads one word where it stands, and answers where to go on from.
func (r *nameReader) step(f *nameFrame, at int) int {
	word := r.word(at)
	leads := f.first == "" || (f.first == "with" && r.punct(at-1, ")"))
	if f.first == "" {
		f.first = word
		if word == "" {
			f.first = `"`
		}
	}

	r.bare(f, at)
	switch word {
	case "from":
		f.selecting = false
	case "order":
		f.ordering = true
	}
	if quietens[word] {
		f.quiet = true
	}

	switch {
	case r.punct(at+1, "."):
		parts, end, ok := r.path(at)
		if ok {
			r.column(f.scope, parts, end)
		}
		// `billing.tax(…)` is a function of a schema, and three parts may start with one.
		if len(parts) <= 2 && (!ok || !r.punct(end, "(")) {
			r.uses = append(r.uses, nameUse{f.scope, at})
		}
		return max(end, at+1)

	case word == "select":
		f.reads, f.listing, f.setting = true, false, false
		f.selecting, f.quiet, f.ordering = true, false, false

	case word == "delete" && leads:
		f.reads = true
		r.listed(f.scope, at+1)

	// The halves of a UNION read from nothing of each other's.
	case setOperators[word] && (setFollows[r.word(at+1)] || r.punct(at+1, "(")):
		outer := f.scope.outer
		f.scope = r.scope(f.scope.parent)
		f.scope.outer, f.united, f.quiet, f.ordering = outer, true, false, false
		f.listing, f.joining, f.setting = false, false, false

	case word == "of" && (r.word(at-1) == "update" || r.word(at-1) == "share"):
		r.listed(f.scope, at+1)

	case word == "over" && r.isName(at+1):
		if decls := r.ctes[r.name(at+1)]; len(decls) == 1 {
			r.refer(decls[0].token, at+1)
		}

	case word == "update" && leads && r.sets(at):
		f.reads, f.listing, f.joining, f.updates = true, true, true, true
		next := at + 1
		for w := r.word(next); w == "low_priority" || w == "ignore" || w == "only"; w = r.word(next) {
			next++
		}
		if r.word(next) == "or" {
			next += 2
		}
		return r.source(f.scope, next)

	case (word == "insert" || word == "replace") && leads:
		for next := at + 1; next <= at+4; next++ {
			if r.word(next) == "into" {
				return r.target(f, next+1)
			}
		}

	case word == "set" && f.updates:
		f.listing, f.setting, f.updates = false, true, false
		r.assigned(f.scope, at+1)

	// `IS DISTINCT FROM` is a comparison.
	case word == "from" && f.reads && r.word(at-1) != "distinct":
		f.listing, f.joining, f.setting = true, true, false
		return r.source(f.scope, at+1)

	case word == "using" && f.first == "delete" && !r.punct(at+1, "("):
		f.listing, f.joining = true, true
		return r.source(f.scope, at+1)

	case (word == "join" || word == "apply" || word == "straight_join") && f.joining:
		return r.source(f.scope, at+1)

	case listEnds[word]:
		f.listing, f.setting, f.selecting = false, false, false
	}
	return at + 1
}

// listed reads `o, u`, the names a DELETE or a FOR UPDATE OF is told to act on.
func (r *nameReader) listed(scope *nameScope, at int) {
	for ; r.isName(at); at += 2 {
		if !r.punct(at+1, ".") {
			r.uses = append(r.uses, nameUse{scope, at})
		}
		if !r.punct(at+1, ",") {
			return
		}
	}
}

// sets says an UPDATE has a SET at its own depth, which is what tells it from the statements that
// only share its first word.
func (r *nameReader) sets(at int) bool {
	for at++; at < len(r.tokens); at++ {
		if closer, ok := r.closers[at]; ok {
			at = closer
			continue
		}
		if r.punct(at, ")") {
			return false
		}
		if r.word(at) == "set" {
			return true
		}
	}
	return false
}

// source reads one table, subquery or function where a statement expects one, and answers where to
// go on from — which is inside it, for whatever holds names of its own.
func (r *nameReader) source(scope *nameScope, at int) int {
	beside := r.word(at-1) == "apply"
	for r.word(at) == "lateral" || r.word(at) == "only" {
		beside = beside || r.word(at) == "lateral"
		at++
	}

	// PostgreSQL's `ROWS FROM (f(1), g(2))`, which reads several functions side by side.
	if r.word(at) == "rows" && r.word(at+1) == "from" {
		scope.opaque = true
		return at + 2
	}

	if r.punct(at, "(") {
		closer, closed := r.closers[at]
		switch next := r.word(at + 1); {
		case !closed || r.punct(at+1, "("):
			scope.opaque = true
		case next == "select" || next == "with" || next == "values" || next == "table":
			r.unknown(scope, closer+1, -1)
			r.isolated[at] = !beside
		default:
			r.groups[at] = true
		}
		return at
	}

	parts, end, ok := r.path(at)
	if !ok || (len(parts) == 1 && notTables[r.word(at)] && !r.punct(end, "(")) {
		scope.opaque = true
		return at
	}

	if closer, call := r.closers[end]; call {
		r.unknown(scope, closer+1, parts[len(parts)-1])
		return end
	}

	alias, next := r.alias(end)
	switch {
	case r.punct(next, "(") && alias != "":
		// `t AS x (a, b)` gives the columns names of its own.
		scope.sources = append(scope.sources, nameSource{
			name: alias, aliased: true, token: next - 1, local: next - 1, at: -1,
		})
		r.declare(next-1, false)
	case !r.endsSource(next):
		scope.opaque = true
	default:
		r.table(scope, parts, alias, next-1, true)
	}
	return end
}

// alias reads the name a source is given, if it is given one, and answers where that ends.
func (r *nameReader) alias(at int) (string, int) {
	if r.word(at) == "as" {
		if r.isName(at + 1) {
			return r.name(at + 1), at + 2
		}
		return "", at
	}
	if r.isName(at) && !clauseWords[r.word(at)] {
		return r.name(at), at + 1
	}
	return "", at
}

func (r *nameReader) endsSource(at int) bool {
	return at >= len(r.tokens) || r.punct(at, ",") || r.punct(at, ")") || clauseWords[r.word(at)]
}

// unknown binds a source whose columns nobody here can say, under its alias or, for a function, the
// token that names it.
func (r *nameReader) unknown(scope *nameScope, at, called int) {
	if alias, next := r.alias(at); alias != "" {
		r.declare(next-1, called >= 0)
		scope.sources = append(scope.sources, nameSource{
			name: alias, aliased: true, token: next - 1, local: next - 1, at: -1,
		})
	} else if called >= 0 {
		scope.sources = append(scope.sources, nameSource{
			name: r.name(called), aliased: true, token: called, local: -1, at: -1,
		})
	} else {
		scope.partial = true
	}
}

// table binds a table and reports the name it was written by. `named` is the alias's own token, and
// queries says a WITH name can stand here.
func (r *nameReader) table(scope *nameScope, parts []int, alias string, named int, queries bool) {
	first, last := parts[0], parts[len(parts)-1]
	bound := nameSource{name: alias, aliased: alias != "", at: -1, token: named, local: named}
	if alias == "" {
		bound.name, bound.token, bound.local = r.name(last), last, -1
	} else {
		r.declare(named, false)
	}

	// A name two queries of the statement share is read as neither.
	query, shared := -1, false
	if len(parts) == 1 && queries {
		query, shared = r.query(last)
	}
	if query >= 0 {
		r.refer(query, last)
		if alias == "" {
			bound.local = query
		}
	} else if !shared {
		r.settled[last] = true
	}

	// Another database's schema, a variable, a table on another server, and the statement's own
	// queries are all named here and none of them is in the catalogue under this name.
	written := r.d.UnquoteIdent(r.tokens[last].Text)
	outside := len(parts) > 2 || strings.Contains(written, "@") || strings.HasPrefix(written, "$") ||
		query >= 0 || shared

	if !outside {
		namespace := r.d.HomeSchema
		if len(parts) == 2 {
			namespace = r.d.UnquoteIdent(r.tokens[first].Text)
			bound.namespace = strings.ToLower(namespace)
		}
		bound.table, bound.at = written, len(r.tables)
		r.tables = append(r.tables, driver.NameRef{
			Start:     r.tokens[last].Start,
			End:       r.tokens[last].End,
			Namespace: namespace,
			Table:     written,
			Elsewhere: r.d.Synonyms || (len(parts) == 1 && r.d.isSystemTable(written)),
		})
	}
	scope.sources = append(scope.sources, bound)
}

// target reads the table an INSERT writes to, and the columns it lists.
func (r *nameReader) target(f *nameFrame, at int) int {
	parts, end, ok := r.path(at)
	if !ok {
		f.scope.opaque = true
		return at
	}

	alias, next := "", end
	if r.word(end) == "as" {
		alias, next = r.alias(end)
	}
	closer, listed := r.closers[next]
	if next < len(r.tokens) && !listed && !insertFollows[r.word(next)] {
		f.scope.opaque = true
		return end
	}

	r.table(f.scope, parts, alias, next-1, r.d.WritesThroughQuery)
	f.updates = r.word(next) == "set"
	if !listed || (closer+1 < len(r.tokens) && !insertFollows[r.word(closer+1)]) {
		return end
	}

	// Only a plain list of names is one: anything else in the parentheses is a query.
	names := []int{}
	for one := next + 1; one < closer; one += 2 {
		if !r.isName(one) || (one+1 != closer && !r.punct(one+1, ",")) {
			return end
		}
		names = append(names, one)
	}
	for _, one := range names {
		r.use(f.scope, "", f.scope.sources[len(f.scope.sources)-1].name, one)
	}
	return end
}

// assigned reads the column a SET gives a value to, where the statement has one table it could be of.
func (r *nameReader) assigned(scope *nameScope, at int) {
	if r.isName(at) && r.punct(at+1, "=") && len(scope.sources) == 1 {
		r.use(scope, "", scope.sources[0].name, at)
	}
}

// column reads `alias.column` or `namespace.table.column`. Longer than that, or called like a
// function, it is something else.
func (r *nameReader) column(scope *nameScope, parts []int, end int) {
	if r.punct(end, "(") || r.punct(end, ".") {
		return
	}
	switch len(parts) {
	case 2:
		r.use(scope, "", r.name(parts[0]), parts[1])
	case 3:
		r.use(scope, r.name(parts[0]), r.name(parts[1]), parts[2])
	}
}

func (r *nameReader) use(scope *nameScope, namespace, source string, at int) {
	written := r.name(at)
	if strings.ContainsAny(written, "@$") || slices.Contains(r.d.HiddenColumns, written) {
		return
	}
	r.columns = append(r.columns, columnUse{
		scope: scope, namespace: namespace, source: source, name: r.tokens[at],
	})
}

// resolve settles every name once the whole statement has been read, because a SELECT names its
// columns before its FROM says what they are columns of.
func (r *nameReader) resolve() []driver.NameRef {
	// `UPDATE o SET … FROM orders o` and `DELETE FROM o USING orders o` name an alias where a table
	// would stand, before saying what it is one of.
	for _, scope := range r.scopes {
		scope.sources = slices.DeleteFunc(scope.sources, func(one nameSource) bool {
			alias := !one.aliased && one.namespace == "" &&
				slices.ContainsFunc(scope.sources, func(other nameSource) bool {
					return other.aliased && other.name == one.name
				})
			if alias && one.at >= 0 {
				r.dropped[one.at] = true
				delete(r.settled, one.token)
				r.uses = append(r.uses, nameUse{scope, one.token})
			}
			return alias
		})
	}

	r.resolveLocals()

	found := []driver.NameRef{}
	for at, one := range r.tables {
		if !r.dropped[at] {
			found = append(found, one)
		}
	}
	for _, use := range r.columns {
		if source, ok := use.scope.find(use.namespace, use.source); ok {
			table := r.tables[source.at]
			table.Start, table.End = use.name.Start, use.name.End
			table.Column = r.d.UnquoteIdent(use.name.Text)
			found = append(found, table)
		}
	}
	slices.SortStableFunc(found, func(a, b driver.NameRef) int { return a.Start - b.Start })
	return found
}

// find answers the one table a name stands for, from the inside out, and nothing where it could be
// two — which is what the halves of a UNION, sharing a scope here, may make of an alias.
func (s *nameScope) find(namespace, name string) (nameSource, bool) {
	for ; s != nil; s = s.parent {
		if s.opaque {
			return nameSource{}, false
		}

		var found *nameSource
		for at := range s.sources {
			one := &s.sources[at]
			if one.name != name || (namespace != "" && (one.aliased || one.namespace != namespace)) {
				continue
			}
			if one.table == "" || (found != nil &&
				(!strings.EqualFold(found.table, one.table) || found.namespace != one.namespace)) {
				return nameSource{}, false
			}
			found = one
		}
		if found != nil {
			return *found, true
		}
	}
	return nameSource{}, false
}

// UnquoteIdent is the name a quoted identifier stands for, and an unquoted one as it is written.
func (d Dialect) UnquoteIdent(text string) string {
	if len(text) < 2 || text[0] != d.IdentQuote || text[len(text)-1] != d.CloseQuote() {
		return text
	}
	closing := string(d.CloseQuote())
	return strings.ReplaceAll(text[1:len(text)-1], closing+closing, closing)
}

func (d Dialect) isSystemTable(name string) bool {
	return slices.ContainsFunc(d.SystemTables, func(prefix string) bool {
		return strings.HasPrefix(strings.ToLower(name), prefix)
	})
}
