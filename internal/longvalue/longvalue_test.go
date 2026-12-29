package longvalue

import (
	"errors"
	"os"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/khanhsnd/vibe-db/internal/domain"
)

func TestShortValueCrossesUntouched(t *testing.T) {
	shelf := NewShelf("run")
	text := strings.Repeat("a", Limit)
	if got := shelf.Keep(text); got != text {
		t.Fatalf("a value of exactly Limit bytes was shortened to %d", len(got))
	}
}

func TestLongValueComesBackByteForByte(t *testing.T) {
	store, shelf := NewStore(), NewShelf("run-1")
	first := `{"tên":"` + strings.Repeat("Nguyễn ", 4000) + `"}`
	second := strings.Repeat(`{"id":1},`, 4000)

	a, b := shelf.Keep(first), shelf.Keep(second)
	store.Put(shelf)

	if len(a) > Limit || !utf8.ValidString(a) || !strings.HasPrefix(a, `{"tên":"Nguyễn `) {
		t.Fatalf("shortened to %d bytes: %.60q", len(a), a)
	}
	// The grid draws 200 characters, and the mark must never be among them.
	if at := utf8.RuneCountInString(a[:strings.Index(a, mark)]); at != front {
		t.Errorf("the front is %d characters, want %d", at, front)
	}
	for short, want := range map[string]string{a: first, b: second, "plain": "plain", "": ""} {
		got, err := store.Whole(short)
		if err != nil || got != want {
			t.Errorf("Whole(%.20q) = %d bytes, %v; want %d", short, len(got), err, len(want))
		}
	}
}

func TestReleasedValueIsRefusedNotCutShort(t *testing.T) {
	store, shelf := NewStore(), NewShelf("run")
	short := shelf.Keep(strings.Repeat("x", Limit+1))
	store.Put(shelf)
	store.Release("run")

	if got, err := store.Whole(short); !errors.Is(err, domain.ErrValueGone) || got != "" {
		t.Fatalf("Whole after Release = %.20q, %v; want ErrValueGone", got, err)
	}
}

func TestKeepRowsIsIdempotent(t *testing.T) {
	shelf := NewShelf("run")
	long, short := strings.Repeat("x", Limit*2), "s"
	rows := [][]*string{{&long, nil, &short}}

	shelf.KeepRows(rows)
	kept := *rows[0][0]
	shelf.KeepRows(rows)

	if len(shelf.packed) != 1 || *rows[0][0] != kept || rows[0][1] != nil || *rows[0][2] != "s" {
		t.Fatalf("packed %d values, row %v", len(shelf.packed), rows[0])
	}
}

func TestPastTheBudgetValuesGoToAFileThatReleaseRemoves(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("TMPDIR", dir)
	t.Setenv("TMP", dir)

	store, shelf := NewStore(), NewShelf("run")
	shelf.budget = 0
	store.Put(shelf)
	want := []string{strings.Repeat("a", Limit*3), strings.Repeat(`{"b":2}`, Limit), strings.Repeat("ê", Limit)}
	kept := []string{}
	for _, text := range want {
		kept = append(kept, shelf.Keep(text))
	}
	store.Settle(shelf)

	left := func() int {
		names, err := os.ReadDir(dir)
		if err != nil {
			t.Fatal(err)
		}
		return len(names)
	}
	if left() != 1 {
		t.Fatalf("%d files, want one for the whole read", left())
	}
	for i := range want {
		if got, err := store.Whole(kept[i]); err != nil || got != want[i] {
			t.Errorf("value %d came back as %d bytes, %v; want %d", i, len(got), err, len(want[i]))
		}
	}

	store.Release("run")
	// A read still going when it was let go of must not open a second file nobody would remove.
	shelf.Keep(want[0])
	if left() != 0 {
		t.Errorf("%d files left behind", left())
	}
}
