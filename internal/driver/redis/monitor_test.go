package redis

import "testing"

// A `CLIENT LIST` line from Redis 7.2 on carries the library a client connected with; the columns read
// it by name, so an older server's line, which has no such field, is the same row with empty cells.
func TestClientFieldsReadTheLibrary(t *testing.T) {
	line := "id=12 addr=10.0.0.5:51234 laddr=10.0.0.1:6379 fd=9 name=billing age=30 idle=0 flags=N " +
		"db=0 sub=0 psub=0 ssub=0 multi=-1 cmd=client|list user=default lib-name=go-redis(,go1.24.0) " +
		"lib-ver=9.7.0"

	fields := clientFields(line)
	if fields["lib-name"] != "go-redis(,go1.24.0)" || fields["lib-ver"] != "9.7.0" {
		t.Errorf("library = %q %q", fields["lib-name"], fields["lib-ver"])
	}

	seen := map[string]bool{}
	for _, column := range clientColumns {
		seen[column.Field] = true
	}
	if !seen["lib-name"] || !seen["lib-ver"] {
		t.Error("the library is not one of the columns")
	}
}
