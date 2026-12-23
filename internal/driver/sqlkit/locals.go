package sqlkit

import (
	"fmt"
	"slices"
	"strings"
	"unicode"

	"github.com/khanhsnd/vibe-db/internal/driver"
)

// cteName is where a query of the statement's own is named, and the token its body ends at.
type cteName struct {
	token, body int
}

// localName is a name a statement makes for itself — an alias, or a CTE — and every place it is used.
type localName struct {
	uses []int
	// called says it names a function's rows, where the name is a column's as well on PostgreSQL.
	called bool
}

func (r *nameReader) declare(token int, called bool) {
	r.locals[token] = &localName{called: called}
	r.settled[token] = true
}

func (r *nameReader) refer(declared, token int) {
	r.settled[token] = true
	if local := r.locals[declared]; local != nil && token != declared {
		local.uses = append(local.uses, token)
	}
}

// query answers the CTE a table's name stands for where it is written, and whether it could be two.
//
// One is only visible inside the parentheses its WITH is in, and only after its own body unless it
// may read itself: `WITH orders AS (SELECT … FROM orders)` reads the table and not itself.
func (r *nameReader) query(at int) (declared int, shared bool) {
	declared = -1
	for _, one := range r.ctes[r.name(at)] {
		open := r.within[one.token]
		closer, closed := r.closers[open]
		if (open >= 0 && (at < open || (closed && at > closer))) || (!r.recursive && at < one.body) {
			continue
		}
		if declared >= 0 {
			return -1, true
		}
		declared = one.token
	}
	return declared, false
}

// resolveLocals settles which declaration each qualifier stands for. What a scope did not understand
// is no obstacle here, unlike for a table: a name nobody accounted for is what `obstacle` looks for.
func (r *nameReader) resolveLocals() {
	for _, use := range r.uses {
		name := r.name(use.token)
		for scope := use.scope; scope != nil; scope = scope.parent {
			held := []nameSource{}
			for _, one := range scope.sources {
				if one.name == name {
					held = append(held, one)
				}
			}
			if len(held) == 0 {
				continue
			}
			if len(held) == 1 {
				if one := held[0]; one.local >= 0 {
					r.refer(one.local, use.token)
				} else {
					// A table under its own name declares nothing, but where it was named is still
					// somewhere to go.
					if r.locals[one.token] == nil {
						r.locals[one.token] = &localName{}
					}
					r.refer(one.token, use.token)
				}
			}
			break
		}
	}
}

// obstacle answers why a name cannot be renamed, or nothing where every place it is written is known.
//
// **It counts rather than trusts.** Renaming is safe only if no use was missed, so every token of
// the statement spelled the same must have been settled as this name or as another: a bare `o` may
// be a column or the whole row of an alias, and one of those is enough to say no.
func (r *nameReader) obstacle(script string, declared int) string {
	name := r.name(declared)
	written := r.d.UnquoteIdent(r.tokens[declared].Text)

	if !r.declares(declared) {
		return fmt.Sprintf("“%s” is the table's own name here. Only an alias or a WITH name can be renamed.", written)
	}
	for at, one := range r.tokens {
		if r.settled[at] || !r.spells(at, name, r.locals[declared].called) {
			continue
		}
		return fmt.Sprintf("“%s” is also on line %d, where what it stands for cannot be told for certain.",
			written, strings.Count(script[:one.Start], "\n")+1)
	}
	return ""
}

// declares tells an alias or a CTE from a table standing under its own name.
func (r *nameReader) declares(token int) bool {
	for _, scope := range r.scopes {
		for _, one := range scope.sources {
			if one.token == token {
				return one.local == token
			}
		}
	}
	return true
}

// spells says a token may be the name given. After a dot it is a column, after a colon a parameter,
// and against a string the string's own prefix.
func (r *nameReader) spells(at int, name string, dotted bool) bool {
	one := r.tokens[at]
	if one.Kind == TokenString {
		// Where names are quoted some other way, `"o"` lexes as a string and may still be a name.
		return r.d.IdentQuote != '"' && strings.EqualFold(one.Text, `"`+name+`"`)
	}
	if !r.isName(at) || r.name(at) != name || r.punct(at-1, ":") || (!dotted && r.punct(at-1, ".")) {
		return false
	}
	return at+1 >= len(r.tokens) || r.tokens[at+1].Kind != TokenString || r.tokens[at+1].Start != one.End
}

func (r *nameReader) localNames(script string) []driver.LocalName {
	found := make([]driver.LocalName, 0, len(r.locals))
	for declared, local := range r.locals {
		one := driver.LocalName{
			Name:    r.d.UnquoteIdent(r.tokens[declared].Text),
			Start:   r.tokens[declared].Start,
			End:     r.tokens[declared].End,
			Uses:    []driver.TextSpan{},
			Blocked: r.obstacle(script, declared),
		}
		slices.Sort(local.uses)
		for _, use := range slices.Compact(local.uses) {
			one.Uses = append(one.Uses, driver.TextSpan{Start: r.tokens[use].Start, End: r.tokens[use].End})
		}
		found = append(found, one)
	}
	slices.SortFunc(found, func(a, b driver.LocalName) int { return a.Start - b.Start })
	return found
}

// Locals is every name the script's statements make for themselves, and where each is used.
func (d Dialect) Locals(script string) []driver.LocalName {
	_, _, readers := d.readNames(script)
	return locals(script, readers)
}

func locals(script string, readers []*nameReader) []driver.LocalName {
	found := []driver.LocalName{}
	for _, reader := range readers {
		found = append(found, reader.localNames(script)...)
	}
	return found
}

// RenameLocal gives the alias or the WITH name at an offset another one, everywhere it is used, and
// refuses where that could change what the statement means.
func (d Dialect) RenameLocal(script string, offset int, name string) driver.LocalRename {
	refuse := func(format string, args ...any) driver.LocalRename {
		return driver.LocalRename{Edits: []driver.TextEdit{}, Refusal: fmt.Sprintf(format, args...)}
	}

	typed := strings.TrimSpace(name)
	name = d.UnquoteIdent(typed)
	if name == "" || strings.ContainsFunc(name, unicode.IsControl) {
		return refuse("A name cannot be empty.")
	}

	_, _, readers := d.readNames(script)
	for _, reader := range readers {
		for _, local := range reader.localNames(script) {
			spans := append([]driver.TextSpan{{Start: local.Start, End: local.End}}, local.Uses...)
			if !slices.ContainsFunc(spans, func(one driver.TextSpan) bool {
				return one.Start <= offset && offset <= one.End
			}) {
				continue
			}
			if local.Blocked != "" {
				return refuse("%s", local.Blocked)
			}

			// A name the statement already uses would be taken for that one, or take its place.
			renamed := map[int]bool{}
			for _, one := range spans {
				renamed[one.Start] = true
			}
			for at, one := range reader.tokens {
				if !renamed[one.Start] && reader.spells(at, strings.ToLower(name), false) {
					return refuse("“%s” is already used in this statement, on line %d.",
						name, strings.Count(script[:one.Start], "\n")+1)
				}
			}

			spelled := name
			if typed != name || !plainName(name) {
				spelled = d.QuoteIdent(name)
			}
			edits := make([]driver.TextEdit, 0, len(spans))
			for _, one := range spans {
				edits = append(edits, driver.TextEdit{Start: one.Start, End: one.End, Text: spelled})
			}
			slices.SortFunc(edits, func(a, b driver.TextEdit) int { return a.Start - b.Start })
			return driver.LocalRename{Edits: edits}
		}
	}
	return refuse("There is no alias or WITH name here to rename.")
}

// reservedNames is what the lists this package lays a script out by leave out, and some engine here
// will not take as an alias unquoted. Quoting one that did not need it changes nothing.
var reservedNames = wordSet(`user column check primary references constraint any some both leading
	trailing array analyse only public level number date rows row rank groups key keys to of current
	current_user current_date current_time session_user localtime system function trigger grant revoke
	mode size session comment file access`)

// plainName says a name reads as itself unquoted on all five engines.
func plainName(name string) bool {
	word := strings.ToLower(name)
	if keywords[word] || clauseWords[word] || notTables[word] || reservedNames[word] {
		return false
	}
	for at, one := range word {
		letter := one >= 'a' && one <= 'z'
		if !letter && (at == 0 || (one != '_' && (one < '0' || one > '9'))) {
			return false
		}
	}
	return true
}
