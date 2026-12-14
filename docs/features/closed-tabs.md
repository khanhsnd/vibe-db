# Closed tabs and the History section

[← Features and UI behaviour](../features.md)

**Closing a query tab does not lose what was typed in it.** A query tab *is* its buffer — nothing
else in the app holds that text ([query-tab.md](query-tab.md#the-tabs-are-still-there-next-time)) —
and a close is one press on a small cross. So every query tab that holds something is kept as it
closes, and can be opened again from the sidebar, from **File ▸ Reopen Closed Query**, or with
**`Ctrl`+`Shift`+`T`** (`⌘`+`Shift`+`T`), as a closed tab is in every browser.

## What is kept

- **Its title, connection, namespace, buffer and row limit** — exactly what the strip keeps of an open
  tab, so a reopened tab is the tab that was closed, pointed where it was. Its result is not kept, for
  the reason a restored tab's is not.
- **Only a query tab, and only one with text in it.** An empty buffer has nothing to give back, and
  every other kind of tab names something on a server and is opened again from the tree in one press.
- **Every close keeps it** — the cross, the wheel, Close All, Close Others, Close to the Left and to
  the Right — in the order the tabs stood, so reopening a bulk close one key at a time walks it back
  from the right.
- **The same text on the same connection is kept once**: closing it again moves it to the front
  rather than standing a second copy beside the first.
- **Thirty at most** (`ClosedQueries.LIMIT`), newest first; the oldest falls off the end. It is a
  safety net and not an archive — a statement worth keeping is a [snippet](snippets.md).
- It is kept in the [preferences file](../frontend.md#where-a-preference-is-kept) under
  `vibe-db.closedQueries` by `stores/closedQueries.ts`, so a tab closed just before the app was shut
  is still there when it opens again. The list, and the rule for what goes in it, is the class
  `ClosedQueries`; the store only keeps it and writes it down.

## Opening one again

**Reopening takes the tab out of the list and opens it as a new query tab**, in front, with its
statement ready to run and **nothing run** — a statement in an editor is the reader's to send. It is
opened whether or not its connection is dialled, and `Execute` is grey until it is, as it is for a
[restored tab](query-tab.md#the-tabs-are-still-there-next-time). A tab whose connection has since been
deleted still opens, its tooltip in the list saying so.

`Ctrl`+`Shift`+`T` opens the newest. It is one listener on the window (`app/reopenKey.ts`) that hears
the key before the editor does, and like every key of the window it does nothing from inside an open
dialog. The File menu's item is drawn dead while the list is empty, so the key is found before it is
needed.

## The History section

**The sidebar's second section** ([window.md](window.md#the-sidebar)) holds two groups, each folded by
its own caret:

- **Closed tabs** — the list above, newest first: the engine's chip, the statement on one line and how
  long ago it was closed. A press opens it; the `✕` under the pointer forgets it without opening it,
  and the bin on the group's header forgets them all. Neither asks first — nothing on any server
  changes, and a list this small is no loss worth a dialog.
- **Ran** — the newest fifty statements of the [query history](results.md#the-history-pane), every
  connection at once, under `Today`, `Yesterday` and then each earlier date: a green or red dot for
  whether the server took it, the engine's chip, the statement and how long ago. A press opens a query
  tab holding it on that connection and namespace, **not run** — the start page's
  [Recent queries](start-page.md#recent-queries-and-saved-queries) do the same. It is `history.json`
  read again whenever a statement anywhere in the window finishes, the section being on screen while
  the reader works; forgetting it is the history pane's `Clear History`, there being one log.

Every row's tooltip says where it would run — `connection › namespace` — and when, over the statement
whole, since the sidebar is too narrow to show more than its first words.
