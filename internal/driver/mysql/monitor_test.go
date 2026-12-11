package mysql

import (
	"testing"

	"github.com/khanhsnd/vibe-db/internal/driver"
)

func ptr(value string) *string { return &value }

// A process list is drawn whether or not the server keeps connect attributes, so the two columns are
// added either way, beside `Host`, and a thread the server named nothing for has empty cells.
func TestWithConnectAttrs(t *testing.T) {
	columns := []driver.Column{{Name: "ID"}, {Name: "User"}, {Name: "Host"}, {Name: "Statement"}}
	rows := [][]*string{
		{ptr("7"), ptr("app"), ptr("10.0.0.5:51234"), nil},
		{ptr("8"), ptr("root"), ptr("localhost"), ptr("SELECT 1")},
	}
	attrs := map[string]connectAttr{
		"7": {program: "billing-worker", client: "Go-MySQL-Driver", version: ""},
	}

	gotColumns, gotRows := withConnectAttrs(columns, rows, attrs)

	var names []string
	for _, column := range gotColumns {
		names = append(names, column.Name)
	}
	want := []string{"ID", "User", "Host", "Program", "Client", "Statement"}
	if len(names) != len(want) {
		t.Fatalf("columns = %v, want %v", names, want)
	}
	for i := range want {
		if names[i] != want[i] {
			t.Fatalf("columns = %v, want %v", names, want)
		}
	}

	if got := gotRows[0][3]; got == nil || *got != "billing-worker" {
		t.Errorf("program = %v, want billing-worker", got)
	}
	if got := gotRows[0][4]; got == nil || *got != "Go-MySQL-Driver" {
		t.Errorf("client = %v, want Go-MySQL-Driver with no trailing space", got)
	}
	if gotRows[1][3] != nil || gotRows[1][4] != nil {
		t.Error("a thread with no attributes should have empty cells")
	}
	if got := gotRows[1][5]; got == nil || *got != "SELECT 1" {
		t.Errorf("statement moved: %v", got)
	}

	// No attributes at all — performance_schema off, or no privilege — is the same shape.
	noColumns, noRows := withConnectAttrs(columns, rows, nil)
	if len(noColumns) != 6 || len(noRows[0]) != 6 {
		t.Errorf("without attributes: %d columns, %d cells", len(noColumns), len(noRows[0]))
	}
}
