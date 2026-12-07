package domain

import "strings"

// What a read-only connection lets through is a **list of reads**, and everything not on it is
// refused. The hazard lists in statement.go are the other way round on purpose — they name what is
// worth a question, and a question nobody needed is only a nuisance — but a refusal that defaulted
// to allowing would let through every write somebody forgot to list, which is the one mistake a
// read-only connection exists to prevent. So the two rules read the same statement and part company
// on what silence means: see Access.Refuses.

// sqlReads is every leading keyword whose statement can be a read. It is *can be*: a statement that
// starts with one of these is still refused when a word anywhere inside it writes (sqlWrites).
//
// `use`, `commit` and `rollback` are here because they change what a connection is looking at and
// never a row; `set` is not, because `SET GLOBAL` outlives the connection, and neither is `pragma`,
// because SQLite spells reading a setting and changing it with the same word.
var sqlReads = map[string]bool{
	"select": true, "with": true, "values": true, "table": true,
	"show": true, "describe": true, "desc": true, "explain": true,
	"use": true, "commit": true, "rollback": true,
}

// sqlWrites is every word that, appearing anywhere in a statement, means it may write — inside a
// CTE (`WITH d AS (DELETE …)`), after a SELECT on an engine that runs a batch as one statement
// (`SELECT 1 DELETE FROM t` on SQL Server), as the target of a SELECT (`SELECT … INTO new_table`,
// `INTO OUTFILE`), or behind an EXPLAIN that runs what it explains (`EXPLAIN ANALYZE DELETE …`).
//
// They are reserved words on every engine here, so an unquoted column cannot be called one. The
// two words left out are left out because they are ordinary functions as well: `REPLACE(a, b, c)`
// and `SET` after an UPDATE that is already here.
var sqlWrites = map[string]bool{
	"insert": true, "update": true, "delete": true, "merge": true, "upsert": true,
	"drop": true, "create": true, "alter": true, "truncate": true, "rename": true,
	"grant": true, "revoke": true, "call": true, "exec": true, "execute": true, "into": true,
}

// SQLStatement is what a SQL statement is going to do, read from its leading keyword, from every
// word it holds (in order, lower case, strings and ordinary comments left out) and from whether it
// carries a WHERE. It answers the Hazard a confirmation is decided by, and whether the statement is
// a read a read-only connection may send.
//
// A statement whose first word reads but which holds a writing word is a **write**: it is answered
// for on production and refused on a read-only connection, which is what `SELECT … INTO`, a
// data-modifying CTE and a T-SQL batch with a DELETE in its middle all are. Two spellings of a word
// that does not write are let through — the `UPDATE` of `FOR UPDATE` and `FOR NO KEY UPDATE`, which
// locks rows and changes none — and an EXPLAIN without ANALYZE plans the statement and never runs it.
func SQLStatement(keyword string, words []string, filtered bool) (hazard Hazard, reads bool) {
	hazard = StatementHazard(keyword, filtered)
	if hazard != HazardNone {
		return hazard, false
	}

	if keyword == "explain" && !hasAny(words, "analyze", "analyse") {
		return HazardNone, true
	}

	for i, word := range words {
		if word == "update" && i > 0 && (words[i-1] == "for" || words[i-1] == "key") {
			continue
		}
		if sqlWrites[word] {
			return HazardWrite, false
		}
	}

	return HazardNone, sqlReads[keyword]
}

func hasAny(words []string, wanted ...string) bool {
	for _, word := range words {
		for _, one := range wanted {
			if word == one {
				return true
			}
		}
	}
	return false
}

// mongoReads is every shell method — and every server command, the first field of a
// `db.runCommand({…})` — that only reads. `aggregate` is one only while no stage writes: see
// MongoAggregate.
var mongoReads = map[string]bool{
	// The shell's own spellings, as the adapter runs them.
	"find": true, "findone": true, "aggregate": true, "count": true, "countdocuments": true,
	"estimateddocumentcount": true, "distinct": true, "getindexes": true, "stats": true,
	"dbstats": true, "getcollectionnames": true,
	// The server's, as `runCommand` carries them.
	"listcollections": true, "listindexes": true, "listdatabases": true, "collstats": true,
	"buildinfo": true, "serverstatus": true, "hostinfo": true, "ping": true, "hello": true,
	"ismaster": true, "connectionstatus": true, "getparameter": true, "getcmdlineopts": true,
	"currentop": true, "top": true, "usersinfo": true, "rolesinfo": true, "replsetgetstatus": true,
	"getlog": true, "datasize": true,
}

// MongoReads says a method, or a command named by runCommand's first field, only reads.
func MongoReads(method string) bool {
	return mongoReads[strings.ToLower(method)]
}

// mongoWritingStages are the two stages that write the pipeline's answer into a collection — and
// replace that collection, in `$out`'s case, which is why the pair is destructive and not a write.
var mongoWritingStages = map[string]bool{"$out": true, "$merge": true}

// MongoAggregate is the hazard of a pipeline, read from the name of each of its stages: nothing,
// unless one of them writes the answer somewhere.
func MongoAggregate(stages []string) Hazard {
	for _, stage := range stages {
		if mongoWritingStages[strings.ToLower(stage)] {
			return HazardDestructive
		}
	}
	return HazardNone
}

// redisReads is every command, or container command and its verb, that only reads. Anything else —
// a command added in a release after this list was written included — is refused on a read-only
// connection, which is the direction a refusal has to fail in.
var redisReads = map[string]bool{
	// Keys and strings.
	"get": true, "mget": true, "strlen": true, "getrange": true, "substr": true, "lcs": true,
	"exists": true, "type": true, "ttl": true, "pttl": true, "expiretime": true,
	"pexpiretime": true, "keys": true, "scan": true, "randomkey": true, "dbsize": true,
	"dump": true, "touch": true, "getbit": true, "bitcount": true, "bitpos": true,
	"bitfield_ro": true, "sort_ro": true,
	// Hashes.
	"hget": true, "hmget": true, "hgetall": true, "hkeys": true, "hvals": true, "hlen": true,
	"hexists": true, "hstrlen": true, "hscan": true, "hrandfield": true, "httl": true,
	"hpttl": true, "hexpiretime": true, "hpexpiretime": true,
	// Lists, sets and sorted sets.
	"lrange": true, "llen": true, "lindex": true, "lpos": true,
	"smembers": true, "sismember": true, "smismember": true, "scard": true, "srandmember": true,
	"sscan": true, "sinter": true, "sunion": true, "sdiff": true, "sintercard": true,
	"zrange": true, "zrangebyscore": true, "zrangebylex": true, "zrevrange": true,
	"zrevrangebyscore": true, "zrevrangebylex": true, "zcard": true, "zcount": true,
	"zlexcount": true, "zscore": true, "zmscore": true, "zrank": true, "zrevrank": true,
	"zscan": true, "zrandmember": true, "zinter": true, "zunion": true, "zdiff": true,
	"zintercard": true,
	// Streams, geo and JSON.
	"xrange": true, "xrevrange": true, "xlen": true, "xread": true, "xpending": true,
	"xinfo stream": true, "xinfo groups": true, "xinfo consumers": true,
	"geopos": true, "geodist": true, "geohash": true, "geosearch": true,
	"georadius_ro": true, "georadiusbymember_ro": true,
	"json.get": true, "json.mget": true, "json.type": true, "json.strlen": true,
	"json.arrlen": true, "json.arrindex": true, "json.objkeys": true, "json.objlen": true,
	"json.resp": true,
	// Scripts that promise not to write — the server refuses one that tries.
	"eval_ro": true, "evalsha_ro": true, "fcall_ro": true,
	// The server, asked about itself.
	"ping": true, "echo": true, "time": true, "info": true, "lastsave": true, "role": true,
	"select":          true,
	"object encoding": true, "object freq": true, "object idletime": true,
	"object refcount": true, "memory usage": true, "memory stats": true,
	"client list": true, "client info": true, "client getname": true, "client id": true,
	"config get": true, "slowlog get": true, "slowlog len": true,
	"command count": true, "command info": true, "command docs": true, "command list": true,
	"acl whoami": true, "acl list": true, "acl users": true, "acl getuser": true, "acl cat": true,
	"cluster info": true, "cluster nodes": true, "cluster slots": true, "cluster shards": true,
	"cluster keyslot": true, "cluster countkeysinslot": true, "cluster getkeysinslot": true,
	"cluster myid": true, "module list": true, "function list": true, "function stats": true,
	"function dump": true, "script exists": true, "latency latest": true,
	"latency history": true,
}

// redisStores is every read that becomes a write when one of its arguments names a key to store the
// answer under: `SORT k STORE dst` overwrites `dst`.
var redisStores = map[string]bool{"sort": true, "georadius": true, "georadiusbymember": true}

// RedisCommand is what a Redis command does, read from its whole argument list: the Hazard a
// confirmation is decided by, and whether it only reads.
func RedisCommand(args []string) (hazard Hazard, reads bool) {
	if len(args) == 0 {
		return HazardNone, false
	}
	name := strings.ToLower(args[0])
	argument := ""
	if len(args) > 1 {
		argument = strings.ToLower(args[1])
	}

	hazard = RedisHazard(name, argument)
	if hazard != HazardNone {
		return hazard, false
	}

	if redisStores[name] {
		for _, one := range args[1:] {
			if lower := strings.ToLower(one); lower == "store" || lower == "storedist" {
				return HazardWrite, false
			}
		}
		return HazardNone, true
	}

	return HazardNone, redisReads[name+" "+argument] || redisReads[name]
}
