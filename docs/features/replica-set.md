# A replica set's secondary

[← Features and UI behaviour](../features.md)

A MongoDB profile names **one** server and the connection is held to it: the addresses a replica set
gives for its members are its own side's, and through a bastion or a forwarded port they may resolve
nowhere here — see [architecture.md](../architecture.md#the-document-store). When that one server is a
**secondary**, though, it takes no writes, and making a database or saving a cell answers `not primary`.

**So a read-write connection follows a secondary to its primary.** The server typed is opened first,
always; if it says it is a secondary, the primary it names is dialled through the same tunnel or proxy
with the same credentials, and the whole session — reads as well as writes, so that what was just
written is what is read back — runs there.

- **It is only ever an improvement.** A primary that cannot be reached within three seconds leaves the
  session on the secondary, reading, and the first write answers
  [`NOT_PRIMARY`](../errors.md). Pointing the connection, or the forwarded port, at the primary is
  what fixes that.
- **It has to be the same set's primary**, and not merely a server at that address: `localhost:27017`
  named by a set behind a forwarded port may be another server altogether on this machine. The set's
  name, its configuration version and its members all have to match.
- **A [read-only](read-only.md) connection stays where it was pointed.** It has nothing to write, and
  a connection to a secondary is how reads are kept off the primary on purpose.
- **An election is not followed.** A primary that steps down while the connection is open answers
  `NOT_PRIMARY` from then on, and reconnecting finds the new one.
