package domain

import "testing"

// TestSQLStatementReadsOnlyFromTheList is the allowlist: a statement is a read when its first word
// is one and no word inside it writes — and refused otherwise, whatever it was missing from.
func TestSQLStatementReadsOnlyFromTheList(t *testing.T) {
	cases := []struct {
		name    string
		keyword string
		words   []string
		hazard  Hazard
		reads   bool
	}{
		{"select", "select", []string{"select", "a", "from", "t"}, HazardNone, true},
		{"cte", "with", []string{"with", "x", "as", "select", "1", "select", "x"}, HazardNone, true},
		{"for update locks", "select", []string{"select", "a", "from", "t", "for", "update"}, HazardNone, true},
		{"for no key update", "select", []string{"select", "for", "no", "key", "update"}, HazardNone, true},
		{"explain plans", "explain", []string{"explain", "delete", "from", "t"}, HazardNone, true},
		{"select into", "select", []string{"select", "into", "t2", "from", "t"}, HazardWrite, false},
		{"cte delete", "with", []string{"with", "d", "as", "delete", "from", "t", "select"}, HazardWrite, false},
		{"tsql batch", "select", []string{"select", "1", "delete", "from", "t"}, HazardWrite, false},
		{"explain analyze runs", "explain", []string{"explain", "analyze", "delete", "from", "t"}, HazardWrite, false},
		{"exec", "exec", []string{"exec", "sp_rename"}, HazardWrite, false},
		{"copy", "copy", []string{"copy", "t", "from", "program"}, HazardWrite, false},
		{"unlisted", "set", []string{"set", "global", "read_only"}, HazardNone, false},
		{"plsql block", "begin", []string{"begin", "null", "end"}, HazardNone, false},
		{"nothing at all", "", nil, HazardNone, false},
	}

	for _, c := range cases {
		hazard, reads := SQLStatement(c.keyword, c.words, true)
		if hazard != c.hazard || reads != c.reads {
			t.Errorf("%s: SQLStatement() = (%q, %v), want (%q, %v)", c.name, hazard, reads, c.hazard, c.reads)
		}
	}
}

func TestMongoAggregateWritesThroughTwoStages(t *testing.T) {
	if got := MongoAggregate([]string{"$match", "$group"}); got != HazardNone {
		t.Errorf("a reading pipeline = %q, want none", got)
	}
	for _, stage := range []string{"$out", "$merge"} {
		if got := MongoAggregate([]string{"$match", stage}); got != HazardDestructive {
			t.Errorf("a pipeline ending in %s = %q, want destructive", stage, got)
		}
	}
	if !MongoReads("countDocuments") || MongoReads("applyOps") {
		t.Error("MongoReads read the list the wrong way round")
	}
}

func TestRedisCommandReadsOnlyFromTheList(t *testing.T) {
	cases := []struct {
		args   []string
		hazard Hazard
		reads  bool
	}{
		{[]string{"GET", "k"}, HazardNone, true},
		{[]string{"CONFIG", "GET", "maxmemory"}, HazardNone, true},
		{[]string{"SORT", "k"}, HazardNone, true},
		{[]string{"SORT", "k", "STORE", "dst"}, HazardWrite, false},
		{[]string{"HMSET", "k", "f", "v"}, HazardWrite, false},
		{[]string{"MODULE", "LOAD", "/x.so"}, HazardDestructive, false},
		{[]string{"SOMETHINGNEW", "k"}, HazardNone, false},
		{nil, HazardNone, false},
	}
	for _, c := range cases {
		hazard, reads := RedisCommand(c.args)
		if hazard != c.hazard || reads != c.reads {
			t.Errorf("RedisCommand(%q) = (%q, %v), want (%q, %v)", c.args, hazard, reads, c.hazard, c.reads)
		}
	}
}
