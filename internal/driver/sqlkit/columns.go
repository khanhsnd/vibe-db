package sqlkit

import (
	"slices"
	"strings"

	"github.com/khanhsnd/vibe-db/internal/driver"
)

// A column written without its table — `SELECT total` — is the hardest name to be sure of: the same
// bare word may be an alias, a type, a unit, a modifier or a function some engine calls without
// parentheses. So a word is only taken for one where **both sides of it say so**: something before it
// that wants a value, and something after it that ends one. Everything else is left alone.

// bareUse is a bare name that stands where a column would.
type bareUse struct {
	scope *nameScope
	token int
}

var (
	// valueFollows is every word after which a value is expected.
	valueFollows = wordSet(`select distinct all where and or not on having by when then else case between
		like ilike rlike regexp glob set returning div mod`)

	// valueEnds is every word that can follow a value, beside the ones the other lists already hold.
	valueEnds = wordSet(`collate regexp glob nulls sounds at separator isnull notnull overlaps member`)

	// neverColumns is every bare word that means something of its own where a value could stand.
	neverColumns = wordSet(`excluded inserted deleted new old unknown maxvalue sysdate systimestamp current_role current_catalog
		current_schema system_user utc_date utc_time utc_timestamp dbtimezone sessiontimezone unbounded
		current preceding following exclude groups conflict duplicate symmetric asymmetric array next
		binary overflow top percent ties boolean varchar2 nvarchar nchar nvarchar2 clob money
		sql_calc_found_rows sql_no_cache sql_cache sql_small_result sql_big_result sql_buffer_result
		distinctrow prior nocycle siblings interval json jsonb bytea numeric signed absent wrapper
		variadic leading trailing both`)

	// valueParens is every keyword whose parentheses hold values. A name that is no keyword is a
	// function, whose parentheses do as well.
	valueParens = wordSet(`in any some all exists using over filter group if values conflict match row
		abs avg cast ceil coalesce concat count date date_trunc day floor greatest hour ifnull json_agg
		json_build_object least left length lower ltrim max min minute month nullif replace right round
		row_number rtrim second string_agg substring sum time timestamp trim upper year`)

	// wordArguments is every function that is told something by a bare word: a unit, a type, a form.
	wordArguments = wordSet(`dateadd datediff datediff_big datepart datename datetrunc date_bucket
		timestampadd timestampdiff extract convert try_convert parse try_parse json_table get_format
		treat openjson normalize last_day json_object json_query raise`)

	// quietens is every clause after which what is written is no longer the columns of a table.
	quietens = wordSet("for option offset fetch limit lock procedure search cycle")

	// reshapes is every clause that makes columns no catalogue has.
	reshapes = wordSet("pivot unpivot match_recognize model")
)

// valueOperators stand between two values, so a name on either side of one is a value.
var valueOperators = wordSet("= < > + - * / % | & ^ <= >= <> != <=> || -> ->> #> #>>")

func beforeValue(one Token) bool {
	return one.Text == "(" || one.Text == "," || valueOperators[one.Text]
}

func afterValue(one Token) bool {
	return one.Text == ")" || one.Text == "," || one.Text == "[" || one.Text == "::" || valueOperators[one.Text]
}

// declaredNames is every name the statement gives something of its own, wherever it does: what an
// ORDER BY may mean by it is then that, and not a column. A function is one too, PostgreSQL naming
// the column of `SELECT count(*)` after it.
func (r *nameReader) declaredNames() map[string]bool {
	found := map[string]bool{}
	list := func(open int) {
		for at := open + 1; at < r.closers[open]; at++ {
			if r.isName(at) {
				found[r.name(at)] = true
			}
		}
	}

	for name, queries := range r.ctes {
		found[name] = true
		for _, one := range queries {
			if r.closers[one.token+1] > 0 {
				list(one.token + 1)
			}
		}
	}
	for at, one := range r.tokens {
		named := r.word(at-1) == "as" || r.endsValue(at-1)
		if one.Kind == TokenString && named {
			found[strings.ToLower(strings.Trim(one.Text, `'"`))] = true
		}
		if !r.isName(at) {
			continue
		}
		if named || r.punct(at+1, "(") {
			found[r.name(at)] = true
		}
		// `x OVER (…)` and `x IN (…)` hold values, and only an alias's parentheses hold names.
		word := r.word(at)
		if named && r.closers[at+1] > 0 && !keywords[word] && !clauseWords[word] {
			list(at + 1)
		}
	}
	return found
}

// endsValue says a token could be the last of a value, so that a name straight after it is an alias.
func (r *nameReader) endsValue(at int) bool {
	if at < 0 {
		return false
	}
	switch one := r.tokens[at]; one.Kind {
	case TokenPunct:
		return one.Text == ")" || one.Text == "]"
	case TokenWord:
		word := r.word(at)
		return word == "end" || !(keywords[word] || clauseWords[word] || valueFollows[word])
	default:
		return true
	}
}

// enter answers the frame of a parenthesis, which reads on as the one around it does unless a query
// of its own starts there.
func (r *nameReader) enter(f *nameFrame, at int) *nameFrame {
	query := queryLeads[r.word(at+1)]
	if f.first == "" && query {
		// `(SELECT …) ORDER BY total` orders by the name of an output, which is no table's.
		f.united = true
	}

	scope := r.scope(f.scope)
	if r.isolated[at] {
		scope.outer = f.scope.outer
	}
	inner := &nameFrame{scope: scope}
	if !query {
		inner.ordering, inner.united = f.ordering, f.united
		inner.quiet = f.quiet || !r.holdsValues(at)
	}
	return inner
}

func (r *nameReader) holdsValues(open int) bool {
	before := open - 1
	if before < 0 {
		return true
	}
	if r.tokens[before].Kind == TokenPunct {
		return beforeValue(r.tokens[before])
	}
	if !r.isName(before) {
		return false
	}
	word := r.word(before)
	if wordArguments[word] || strings.HasPrefix(word, "xml") {
		return false
	}
	// `CAST(x AS varchar(max))`, and `x::numeric(10, 2)`.
	if r.word(before-1) == "as" || r.punct(before-1, "::") {
		return false
	}
	return valueParens[word] || valueFollows[word] || !(keywords[word] || clauseWords[word])
}

// bare takes a word for a column where nothing else can stand.
func (r *nameReader) bare(f *nameFrame, at int) {
	word := r.word(at)
	if f.quiet || (f.united && f.ordering) || r.reshaped || r.punct(at+1, ".") || r.punct(at+1, "(") ||
		keywords[word] || clauseWords[word] || reservedNames[word] || neverColumns[word] ||
		valueFollows[word] || quietens[word] {
		return
	}
	if r.d.QuotedMayBeText && r.tokens[at].Kind == TokenIdent && strings.HasPrefix(r.tokens[at].Text, `"`) {
		return
	}

	opens := valueFollows[r.word(at-1)]
	if at > 0 && r.tokens[at-1].Kind == TokenPunct {
		opens = beforeValue(r.tokens[at-1])
	}
	if !opens || !r.closesValue(f, at) {
		return
	}
	r.bares = append(r.bares, bareUse{f.scope, at})
}

func (r *nameReader) closesValue(f *nameFrame, at int) bool {
	next := at + 1
	if next >= len(r.tokens) {
		return true
	}
	switch one := r.tokens[next]; one.Kind {
	case TokenPunct:
		if one.Text == "=" {
			// `f(name => 1)` names an argument, and SQL Server's `SELECT total = 1` names an output.
			before := r.word(at - 1)
			output := f.selecting && (r.punct(at-1, ",") || before == "select" || before == "distinct")
			if output {
				r.declared[r.name(at)] = true
			}
			return !output && !(r.punct(next+1, ">") && r.tokens[next+1].Start == one.End)
		}
		return afterValue(one)
	case TokenWord:
		word := r.word(next)
		return keywords[word] || clauseWords[word] || valueEnds[word] || f.selecting
	case TokenIdent:
		return f.selecting
	}
	return false
}

// bareColumns answers what each bare name could be a column of, and leaves out one that could be
// anything besides: a name the statement declares, a query whose columns nobody here can say.
func (r *nameReader) bareColumns() []driver.BareColumn {
	named := map[int]bool{}
	for _, one := range r.columns {
		named[one.name.Start] = true
	}
	for _, scope := range r.scopes {
		for _, one := range scope.sources {
			r.declared[one.name] = true
		}
	}

	found := []driver.BareColumn{}
	for _, use := range r.bares {
		name, token := r.name(use.token), r.tokens[use.token]
		if named[token.Start] || r.declared[name] || strings.ContainsAny(name, "@$") ||
			slices.Contains(r.d.HiddenColumns, name) {
			continue
		}
		if tables := r.reachable(use.scope); len(tables) > 0 {
			found = append(found, driver.BareColumn{
				Start:     token.Start,
				End:       token.End,
				Column:    r.d.UnquoteIdent(token.Text),
				Tables:    tables,
				Elsewhere: r.d.BareCalls,
			})
		}
	}
	return found
}

// reachable is every table a bare name in a scope could be a column of, and nothing where one of the
// things it reads from is not a table or was not understood.
func (r *nameReader) reachable(scope *nameScope) []driver.TableRef {
	found := []driver.TableRef{}
	for ; scope != nil; scope = scope.outer {
		if scope.opaque || scope.partial {
			return nil
		}
		for _, one := range scope.sources {
			if one.table == "" {
				return nil
			}
			ref := driver.TableRef{Namespace: r.tables[one.at].Namespace, Table: one.table}
			if !slices.Contains(found, ref) {
				found = append(found, ref)
			}
		}
	}
	return found
}
