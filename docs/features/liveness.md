# Whether a connection is still open

[← Features and UI behaviour](../features.md)

A session is opened once and the server can go away at any moment after it — the network drops, the
laptop sleeps, the server restarts, a bastion closes the tunnel. **`Connected` is therefore checked,
not remembered**: what the [pill on the top bar](shell.md), the tree's status dot and the start
page's cards say is the answer to the last time the server was asked.

## How it is asked

Every open connection is **pinged** — `ConnectionAPI.Ping`, the driver's own `Session.Ping`, given
five seconds at most — by `useConnectionWatch`:

- every **fifteen seconds**;
- when the window **regains focus**, and when the machine goes **online or offline**;
- **at once** whenever any bound call fails with `CONNECTION_LOST`, `HOST_UNREACHABLE`, `TIMEOUT` or
  `SESSION_NOT_FOUND` (`onConnectionTrouble` in `bridge/errors.ts`), so a statement that failed for
  lack of a server is not followed by a pill that still says `Connected`.

A ping goes through the session's pool, so it is a question about the **server** and not about one
socket: a connection the server cut while idle is replaced on the way, and answers.

## What it says

- A ping that fails turns the connection **`lost`**: a pill appears, reading **`Connection lost`** in the
  danger colour, its hover and the bottom bar say why (the error's own message), and the tree's dot
  pulses red.
- The first ping that answers turns it back to **`Connected`** by itself.
- **Nothing reconnects and no session is closed.** The tree keeps what it had read, the next
  statement dials afresh through the pool, and `Disconnect` stays the reader's. What a lost
  connection did to an open transaction is [transaction.md](transaction.md)'s.
- An answer about a session that was closed or replaced while the ping was out is thrown away.
