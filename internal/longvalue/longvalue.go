// Package longvalue holds the values too long to be worth sending to the window.
//
// A bound method's answer reaches the WebView as one JavaScript string that is escaped twice, copied
// several times over and turned into UTF-16 on the way, so a value costs around fifteen times its own
// size before it is drawn — and a grid then draws two hundred characters of it. A thousand rows of a
// 200 KB JSON column took three gigabytes on this side and more than that on the other.
//
// So a long value stays here, packed, and what crosses is the front of it with a mark at the end that
// says which one it is. The mark is what comes back when the reader wants the whole of it, or writes
// or exports a row that holds one. See docs/features/long-values.md.
package longvalue

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"sync"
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
	packed  [][]byte
	scratch []byte
}

func NewShelf(id string) *Shelf {
	return &Shelf{id: id}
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
	s.packed = append(s.packed, slices.Clone(s2.Encode(s.scratch, []byte(text))))

	return head(text) + mark + s.id + ":" + strconv.Itoa(at) + ":" + strconv.Itoa(len(text)) + mark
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
	text, err := s2.Decode(nil, s.packed[at])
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

// Put keeps a finished read's values. A read that had none long enough leaves nothing behind.
func (s *Store) Put(shelf *Shelf) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if len(shelf.packed) == 0 {
		delete(s.shelves, shelf.id)
		return
	}
	shelf.scratch = nil
	s.shelves[shelf.id] = shelf
}

func (s *Store) Release(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.shelves, id)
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
