# The start page

[← Features and UI behaviour](../features.md)

**With no tab open the work area is a start page** (`app/layout/StartPage.tsx`): closing the last tab, or opening the app with nothing restored, lands here.
Every card on it is a door to something the app already does, so it decides nothing of its own and
runs nothing.

## With nothing saved

**While no connection and no object store is saved, the page is one question** (`FirstRun.tsx`):
paste a connection string, or pick what to connect to.

- **Both open the ordinary [connection dialog](connections.md)** on its form, with what is known filled
  in, so there is one Test and one Save and nothing is stored before the reader has seen it.
- **The string is read as it is typed** (`features/connections/connectionString.ts`) and the line under
  the box says what was found — the password is said to be there and never repeated. `postgres://`,
  `mysql://`, `sqlite://`, `sqlserver://`, `oracle://`, `mongodb://`, `redis://` and `rediss://` are
  read. `sslmode` becomes the TLS mode; any other option has no box in the form and is **named as not
  used** rather than dropped quietly.
- **`mongodb+srv://` and a list of several hosts are refused**, saying so: a profile dials one host and
  port. What is *valid* is still the Go side's answer, on Test or Save.

## Four connections

**The four connections dialled last**, newest first, each as a card: the engine's chip and name, the
[status](connections.md) in words beside its dot, the name the reader gave it with its
[environment's badge](connections.md#which-environment-a-connection-is-for), and the host — or the
file, for an engine that is one. Fewer than four dialled ever and the rest are topped up from the
saved list in its own order; fewer than four saved at all and the last place is **New Connection**.

- **`Open` is the press the connection's caret in the tree makes**: a shut connection is dialled —
  the password prompt and every failure are the tree's — and an open one that is folded is unfolded;
  either way its row is selected, so the bar and New Query follow it.
- **What was dialled last is a preference**, `vibe-db.recentConnections` in the
  [preferences file](../frontend.md#where-a-preference-is-kept), moved to the front once the server
  has taken the connection. A connection the server refused is not one worth offering first.

## Recent queries and saved queries

Under the cards, two side by side, **eight columns to four**:

- **Recent queries** is the eight statements the [query history](results.md#the-history-pane) holds
  last, newest first: a green or red dot for whether the server took it, the statement on one line,
  the connection it ran on and how long ago. A click opens a query tab holding it, on that connection
  and namespace — **not run**, a statement in an editor being the reader's to send. `New Query` in the
  card's head is the bar's own.
- **Saved queries** is the [snippet library](snippets.md): each by name, with its engine where it is
  tagged with one and its description, or its first line where it has none. A click opens a query tab
  holding the body, on an open connection of its engine if there is one and otherwise on any open
  one — a snippet names no connection — and runs nothing.

The history is read when the page is shown, and a failed read leaves its card saying it is empty.
