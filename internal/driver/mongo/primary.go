package mongo

import (
	"context"
	"net"
	"slices"
	"strconv"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	mgo "go.mongodb.org/mongo-driver/v2/mongo"

	"github.com/khanhsnd/vibe-db/internal/domain"
	"github.com/khanhsnd/vibe-db/internal/driver"
)

// followTimeout bounds the whole of looking for a primary, because the reader waits for it on top of
// a connection that has already been made. A name that resolves nowhere fails at once; this is for
// an address that swallows the dial.
const followTimeout = 3 * time.Second

// member is what a server says about itself and the replica set it is in.
type member struct {
	SetName    string   `bson:"setName"`
	SetVersion int64    `bson:"setVersion"`
	Hosts      []string `bson:"hosts"`
	Primary    string   `bson:"primary"`
	Me         string   `bson:"me"`
	Writable   bool     `bson:"isWritablePrimary"`
	Secondary  bool     `bson:"secondary"`
}

func readMember(ctx context.Context, client *mgo.Client) (member, error) {
	var one member
	err := client.Database(adminDatabase).RunCommand(ctx, bson.D{{Key: "hello", Value: 1}}).Decode(&one)
	return one, err
}

// isPrimaryOf is whether this is the primary `secondary` named, and not merely a server that answers
// at the address it gave. A set reached through a forwarded port may call its primary `localhost`,
// which on this machine can be somebody else's server altogether — and a write must not land there.
func (m member) isPrimaryOf(secondary member) bool {
	return m.Writable &&
		m.Me == secondary.Primary &&
		m.SetName == secondary.SetName &&
		m.SetVersion == secondary.SetVersion &&
		slices.Equal(m.Hosts, secondary.Hosts)
}

// primaryOf dials the primary of the set `client` is a secondary of, and answers nil where there is
// nothing to follow or it cannot be reached from here.
//
// It is **not** topology discovery, which options.go turns off for a reason that still holds: the
// address a set names may resolve nowhere on this machine. So the server the reader typed is the one
// that has to open, and the primary is only ever an improvement on it — a failure here is silent and
// leaves a session that reads, whose first write answers `domain.ErrNotPrimary`.
//
// A read-only connection never follows: it has no write to send, and somebody pointing one at a
// secondary is keeping its reads off the primary on purpose.
func primaryOf(
	ctx context.Context,
	client *mgo.Client,
	profile domain.ConnectionProfile,
	creds driver.Credentials,
	tunnel driver.Dialer,
) *mgo.Client {
	if profile.Access.ReadOnly() {
		return nil
	}

	ctx, cancel := context.WithTimeout(ctx, followTimeout)
	defer cancel()

	here, err := readMember(ctx, client)
	if err != nil || !here.Secondary || here.Primary == "" {
		return nil
	}

	// The profile's own address is replaced rather than the option built from it, so that a
	// certificate is checked against the host actually dialled.
	host, port, err := net.SplitHostPort(here.Primary)
	if err != nil {
		return nil
	}
	profile.Host = host
	if profile.Port, err = strconv.Atoi(port); err != nil {
		return nil
	}

	primary, err := connect(ctx, profile, creds, tunnel)
	if err != nil {
		return nil
	}
	if there, err := readMember(ctx, primary); err != nil || !there.isPrimaryOf(here) {
		disconnect(primary)
		return nil
	}
	return primary
}
