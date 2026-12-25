package sqlkit

import (
	"context"
	"database/sql"
	"strings"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

// TransactionWords is how an engine spells the three statements a transaction is typed with, each a
// list because every engine takes more than one spelling. They are written in lower case with one
// space between words. An engine that opens a transaction by itself, as Oracle does, has no Begin.
type TransactionWords struct {
	Begin    []string
	Commit   []string
	Rollback []string
}

// transactionVerb is which of the three a typed statement is, and the zero value is none of them.
type transactionVerb int

const (
	notTransaction transactionVerb = iota
	beginsTransaction
	commitsTransaction
	rollsBackTransaction
)

// Typed runs a statement the reader typed if it is one that opens or ends a transaction, and answers
// false — having run nothing — for every other. It is what an adapter's Query asks first.
//
// A typed `BEGIN` sent like any other statement would open a transaction on whichever pooled
// connection it landed on and leave it there: the statements after it run somewhere else, already
// committed, and the `ROLLBACK` at the end undoes nothing. So it opens **this** transaction, the one
// the button opens, and there is still one of them per session.
//
// A `COMMIT` or a `ROLLBACK` with nothing open is left to the server, which has its own answer for
// one — most scripts that end in a stray COMMIT mean nothing by it.
func (t *Txn) Typed(
	ctx context.Context,
	ns driver.Namespace,
	statement string,
) (driver.QueryResult, bool, error) {
	verb, options, err := t.Dialect.transaction(statement)
	if verb == notTransaction || (verb != beginsTransaction && !t.InTransaction()) {
		return driver.QueryResult{}, false, nil
	}
	if err != nil {
		return driver.QueryResult{}, true, err
	}

	switch verb {
	case beginsTransaction:
		err = t.begin(ctx, ns, options)
	case commitsTransaction:
		err = t.Commit(ctx)
	default:
		err = t.Rollback(ctx)
	}
	if err != nil {
		return driver.QueryResult{}, true, err
	}
	return driver.QueryResult{Rows: [][]*string{}}, true, nil
}

// transaction reads which of the three a statement is and, for one that begins, what it asked of the
// transaction. An error is a statement that is one of the three and asks for something this app
// cannot carry out, which is refused rather than run as though it had not been asked.
//
// What is **not** one of the three is anything that leaves the transaction open: a rollback to a
// savepoint, a `… AND CHAIN`, a prepared transaction. Those are ordinary statements and run on the
// transaction's own connection.
func (d Dialect) transaction(statement string) (transactionVerb, *sql.TxOptions, error) {
	words := []string{}
	for _, one := range d.Lex(statement) {
		if one.Kind != TokenComment {
			words = append(words, strings.ToLower(one.Text))
		}
	}

	if rest, ok := after(words, d.Transactions.Begin); ok {
		// MariaDB's `BEGIN NOT ATOMIC` opens a block of statements and not a transaction.
		if starts(rest, "not atomic") {
			return notTransaction, nil, nil
		}
		options, ok := transactionOptions(rest)
		if !ok {
			return beginsTransaction, nil, refusedOption(rest)
		}
		return beginsTransaction, options, nil
	}

	if rest, ok := after(words, d.Transactions.Commit); ok {
		switch {
		case ends(rest):
			return commitsTransaction, nil, nil
		case starts(rest, "and chain"), starts(rest, "prepared"):
			return notTransaction, nil, nil
		default:
			// Sent as it is it might end the transaction underneath this side, which would go on
			// calling it open.
			return commitsTransaction, nil, refusedOption(rest)
		}
	}

	// What follows a ROLLBACK otherwise is a savepoint, and only the server knows its name.
	if rest, ok := after(words, d.Transactions.Rollback); ok && ends(rest) {
		return rollsBackTransaction, nil, nil
	}
	return notTransaction, nil, nil
}

func refusedOption(rest []string) error {
	return domain.Unsupported("a typed transaction with `" +
		strings.ToUpper(strings.Join(rest, " ")) + "`")
}

// ends says nothing after a COMMIT or a ROLLBACK keeps it from ending the transaction.
func ends(rest []string) bool {
	switch strings.Join(rest, " ") {
	case "", "and no chain", "release", "no release", "and no chain no release":
		return true
	}
	return false
}

// after answers what follows the longest of these spellings that the statement starts with.
func after(words, spellings []string) ([]string, bool) {
	longest := -1
	for _, spelling := range spellings {
		if length := len(strings.Fields(spelling)); length > longest && starts(words, spelling) {
			longest = length
		}
	}
	if longest < 0 {
		return nil, false
	}
	return words[longest:], true
}

func starts(words []string, phrase string) bool {
	wanted := strings.Fields(phrase)
	if len(words) < len(wanted) {
		return false
	}
	for i, word := range wanted {
		if words[i] != word {
			return false
		}
	}
	return true
}

var isolationLevels = map[string]sql.IsolationLevel{
	"isolation level read uncommitted": sql.LevelReadUncommitted,
	"isolation level read committed":   sql.LevelReadCommitted,
	"isolation level repeatable read":  sql.LevelRepeatableRead,
	"isolation level serializable":     sql.LevelSerializable,
}

// transactionOptions reads the two things `database/sql` can ask of a transaction — how isolated it
// is and whether it may write — and answers false for anything else.
func transactionOptions(rest []string) (*sql.TxOptions, bool) {
	options := &sql.TxOptions{}
	for len(rest) > 0 {
		switch {
		case rest[0] == ",":
			rest = rest[1:]
		case starts(rest, "read only"):
			options.ReadOnly = true
			rest = rest[2:]
		case starts(rest, "read write"):
			options.ReadOnly = false
			rest = rest[2:]
		default:
			taken := 0
			for phrase, level := range isolationLevels {
				if starts(rest, phrase) {
					options.Isolation, taken = level, len(strings.Fields(phrase))
				}
			}
			if taken == 0 {
				return nil, false
			}
			rest = rest[taken:]
		}
	}
	return options, true
}
