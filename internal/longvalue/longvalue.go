// Package longvalue holds the values too long to be worth sending to the window.
//
// A bound method's answer reaches the WebView as one JavaScript string that is escaped twice, copied
// several times over and turned into UTF-16 on the way, so a value costs around fifteen times its own
// size before it is drawn — and a grid then draws two hundred characters of it. A thousand rows of a
// 200 KB JSON column took three gigabytes on this side and more than that on the other.
//
// So a long value stays here, packed — in memory up to a budget and in a temporary file past it — and what crosses is the front of it with a mark at the end that
// says which one it is. The mark is what comes back when the reader wants the whole of it, or writes
// or exports a row that holds one. See docs/features/long-values.md.
package longvalue

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/klauspost/compress/s2"

	"github.com/khanhsnd/vibe-db/internal/domain"
)

const (
	// Limit is how long a value may be, in bytes, and still cross whole.
	Limit = 4096

	// front is how many characters of a longer one cross. A grid draws 200 of them; the rest is what
	// an in-memory sort has to order by.
	front = 512

	// inMemory is how much of one read is held in memory, packed. A query is read to its end, so what
	// it holds is bounded by the table and by nothing else; past this the values go to a file.
	inMemory = 64 << 20

	// spillName is what that file is called, for Sweep to know one by.
	spillName = "vibe-db-values-*"

	// mark opens and closes the reference at the end of a shortened value. It is a private-use
	// character, so no text anybody stores ends in one by accident — and a reference is only ever
	// believed where the read it names is one this store holds.
	mark = "\uE000"
)

// Shelf is the long values of **one read**. It implements driver.ValueKeeper, so a driver can hand
// each value over as it is scanned and never hold a page of them at once.
type Shelf struct {
	id string

	mu      sync.Mutex
	packed  []packed
	scratch []byte
	budget  int

	file    *os.File
	written int64
	// closed is a shelf let go of while its read was still running: it keeps nothing more, or the
	// file it opened next would be one nobody was left to remove.
	closed bool
}

// packed is one value: the bytes themselves, or where in the file they are.
type packed struct {
	bytes []byte
	at    int64
	size  int
}

func NewShelf(id string) *Shelf {
	return &Shelf{id: id, budget: inMemory}
}

// Keep answers with what is to cross the wire for a value: the value itself where it is short, and
// the front of it with a reference otherwise.
func (s *Shelf) Keep(text string) string {
	if len(text) <= Limit {
		return text
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	// Packed through one scratch buffer and then copied to its own size: the encoder allocates for
	// the worst case, and keeping what it returned would keep the whole of that.
	if need := s2.MaxEncodedLen(len(text)); need > len(s.scratch) {
		s.scratch = make([]byte, need)
	}
	at := len(s.packed)
	if !s.closed {
		s.packed = append(s.packed, s.put(s2.Encode(s.scratch, []byte(text))))
	}

	return head(text) + mark + s.id + ":" + strconv.Itoa(at) + ":" + strconv.Itoa(len(text)) + mark
}

// put keeps one packed value where there is room for it. A file that cannot be written is not worth
// failing a read over, so the value is then held in memory like the ones before it.
func (s *Shelf) put(value []byte) packed {
	if len(value) <= s.budget {
		s.budget -= len(value)
		return packed{bytes: slices.Clone(value)}
	}

	if s.file == nil {
		file, err := os.CreateTemp("", spillName)
		if err != nil {
			return packed{bytes: slices.Clone(value)}
		}
		s.file = file
	}
	if _, err := s.file.WriteAt(value, s.written); err != nil {
		return packed{bytes: slices.Clone(value)}
	}
	one := packed{at: s.written, size: len(value)}
	s.written += int64(len(value))
	return one
}

func (s *Shelf) close() {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.packed, s.scratch, s.closed = nil, nil, true
	if s.file != nil {
		s.file.Close()
		os.Remove(s.file.Name())
		s.file = nil
	}
}

// KeepRows shortens in place whatever a driver answered with whole. A value Keep has already seen is
// short by now, so running it over rows a driver shortened itself changes nothing.
func (s *Shelf) KeepRows(rows [][]*string) {
	for _, row := range rows {
		for at, value := range row {
			if value != nil && len(*value) > Limit {
				kept := s.Keep(*value)
				row[at] = &kept
			}
		}
	}
}

func (s *Shelf) whole(at int) (string, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if at < 0 || at >= len(s.packed) {
		return "", false, nil
	}
	one := s.packed[at]
	value := one.bytes
	if value == nil {
		value = make([]byte, one.size)
		if _, err := s.file.ReadAt(value, one.at); err != nil {
			return "", false, fmt.Errorf("read back a long value: %w", err)
		}
	}
	text, err := s2.Decode(nil, value)
	if err != nil {
		return "", false, fmt.Errorf("unpack a long value: %w", err)
	}
	return string(text), true, nil
}

// Store is every read whose rows are still on a screen, by the read's own run id. The frontend says
// when a read has left the screen, and that is the only thing that forgets one.
type Store struct {
	mu      sync.Mutex
	shelves map[string]*Shelf
}

func NewStore() *Store {
	return &Store{shelves: map[string]*Shelf{}}
}

// Put makes a read's values answerable, which may be while it is still running.
func (s *Store) Put(shelf *Shelf) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.shelves[shelf.id] = shelf
}

// Settle is a read that has finished: it packs nothing more, and one that had no value long enough
// leaves nothing behind.
func (s *Store) Settle(shelf *Shelf) {
	shelf.mu.Lock()
	shelf.scratch = nil
	empty := len(shelf.packed) == 0
	shelf.mu.Unlock()

	if empty {
		s.Release(shelf.id)
	}
}

func (s *Store) Release(id string) {
	s.mu.Lock()
	shelf := s.shelves[id]
	delete(s.shelves, id)
	s.mu.Unlock()

	if shelf != nil {
		shelf.close()
	}
}

// Close lets go of every read there is, which is what takes their files off the disk.
func (s *Store) Close() {
	s.mu.Lock()
	held := s.shelves
	s.shelves = map[string]*Shelf{}
	s.mu.Unlock()

	for _, shelf := range held {
		shelf.close()
	}
}

// staleAfter is how old a file has to be before Sweep takes it for one a crash left behind rather
// than one another window of this app is still writing.
const staleAfter = 24 * time.Hour

// Sweep removes the files of an app that never got to close: they hold values out of somebody's
// database, and nothing else would ever remove one.
func Sweep() {
	left, _ := filepath.Glob(filepath.Join(os.TempDir(), spillName))
	for _, path := range left {
		if info, err := os.Stat(path); err == nil && time.Since(info.ModTime()) > staleAfter {
			os.Remove(path)
		}
	}
}

// Whole answers with the value a reference names, and with any other text as it is — so it can be
// asked about every value on its way out and only the shortened ones are changed.
//
// A reference to a read that has gone is domain.ErrValueGone and never the text it was handed: that
// text is the front of a value, and writing it back would cut the stored one short.
func (s *Store) Whole(text string) (string, error) {
	id, at, ok := reference(text)
	if !ok {
		return text, nil
	}

	s.mu.Lock()
	shelf := s.shelves[id]
	s.mu.Unlock()
	if shelf == nil {
		return "", domain.ErrValueGone
	}

	whole, found, err := shelf.whole(at)
	if err != nil {
		return "", err
	}
	if !found {
		return "", domain.ErrValueGone
	}
	return whole, nil
}

// reference reads the mark off the end of a value: `…<mark>id:index:length<mark>`.
func reference(text string) (id string, at int, ok bool) {
	body, closed := strings.CutSuffix(text, mark)
	if !closed {
		return "", 0, false
	}
	opened := strings.LastIndex(body, mark)
	if opened < 0 {
		return "", 0, false
	}

	parts := strings.Split(body[opened+len(mark):], ":")
	if len(parts) != 3 {
		return "", 0, false
	}
	at, err := strconv.Atoi(parts[1])
	if err != nil {
		return "", 0, false
	}
	if _, err := strconv.Atoi(parts[2]); err != nil {
		return "", 0, false
	}
	return parts[0], at, true
}

// head is the first characters of a text, cut between two of them and never inside one.
func head(text string) string {
	end := 0
	for range front {
		if end >= len(text) {
			break
		}
		_, size := utf8.DecodeRuneInString(text[end:])
		end += size
	}
	return text[:end]
}
