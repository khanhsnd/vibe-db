# Memory baseline

WebView2 *is* Chromium. Wails buys a ~11 MB binary and an engine shared with the OS, **not** a
small resident set. Do not repeat a claim that this shell is lightweight on RAM: choosing Wails
over Electron buys a 11 MB binary instead of a ~150 MB one, no bundled Node runtime, and a browser
engine shared with the rest of the OS — it does not buy a fundamentally smaller resident set. Any
Chromium-webview shell (Wails, Tauri, Neutralino) lands in the same place. Only a native-UI toolkit
avoids the Chromium floor.

Measured on Windows 11 (26200), Intel i5-12400, 24 GB RAM, production build, empty window,
13 other Edge/WebView2 processes already running:

| Process | Private WS | Total WS |
|---|---|---|
| `vibe-db.exe` (Go host) | 38 MB | 66 MB |
| `msedgewebview2.exe` × 6 (browser, gpu, renderer, 2× utility, crashpad) | 105 MB | 352 MB |
| **Total** | **~143 MB** | **~418 MB** |

Read the private column: total working set double-counts Chromium pages that are genuinely
shared with the system WebView2 runtime and with Edge.

Re-measure after each milestone and record it here, so a regression is visible:

| Milestone | Private WS | Total WS |
|---|---|---|
| Step 0 — empty window | 143 MB | 418 MB |
| Step 2 — MySQL connect | 116 MB | 399 MB |

Treat differences under ~30 MB as noise: the shared-page total moves with how much Edge/WebView2 is
already running, so runs are not directly comparable at that resolution.

A page of long values is the one thing that ever broke this, and it is measured apart: 1 000 rows of a
200 KB JSON column, on Linux, the Go side against SQLite and the page in headless Chromium.

| 1 000 × 200 KB | Go, peak | Renderer |
|---|---|---|
| Every value crossing whole (the bridge's own steps, replayed) | ~3 000 MB | crashed at half that size |
| [Long values](features/long-values.md) kept back | 115 MB | 186 MB |

One thing added since is worth knowing rather than measuring: **a value that is not valid UTF-8 is
carried as hex, so it costs a little over twice its own size** on the wire and in the grid. It is
not a choice — bytes that are not text cannot cross a JSON string intact — but it means a page of
blob columns is a page of hex, and what bounds it is a table's page size, or the `LIMIT` a query carries
([row-limit.md](features/row-limit.md)) — past 4 KB each it is a long value and stays out of the window. Text is unaffected: it stays text.
