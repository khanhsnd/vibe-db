<div align="center">

<img src="build/appicon.png" width="96" alt="Vibe DB icon">

# Vibe DB

**One desktop client for your SQL databases, document stores, key-value stores and S3 buckets.**

[![Latest release](https://img.shields.io/github/v/release/khanhsnd/vibe-db?label=release)](https://github.com/khanhsnd/vibe-db/releases/latest)
![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-informational)
![Go](https://img.shields.io/badge/Go-1.26-00ADD8?logo=go&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Wails](https://img.shields.io/badge/Wails-v2-DF0000)

[Install](#install) · [Features](#features) · [Use it from Claude (MCP)](#use-it-from-claude-mcp) · [Build from source](#build-from-source) · [Documentation](#documentation)

<br>

<img src="docs/images/table.png" alt="Browsing a table's rows in Vibe DB" width="100%">

</div>

## Why Vibe DB

Vibe DB is a desktop database client. It runs as a small Go program in a native window, using the
operating system's own WebView instead of bundling Chromium. You get one tree, one grid and one
editor for every engine you connect to.

| | Typical desktop database client | Vibe DB |
|---|---|---|
| **Engines** | One family per app, or a separate edition per engine | SQL, MongoDB, Redis and S3 buckets in one window |
| **Runtime** | A bundled Chromium or JVM | The OS WebView and one Go binary |
| **Schema changes** | Applied, sometimes after a preview | Always shows the exact statement it will run first |
| **Production safety** | Up to you | Environment labels confirm destructive statements; a connection can be read-only |
| **AI agents** | Not built in | `vibe-db mcp` gives Claude read-only access to the connections you choose |

| Engine | |
|---|---|
| **SQL** | MySQL · PostgreSQL · SQLite · SQL Server · Oracle |
| **Document** | MongoDB |
| **Key-value** | Redis |
| **Object storage** | Amazon S3, Cloudflare R2, MinIO, DigitalOcean Spaces, Wasabi, Google Cloud Storage and any other S3-compatible service |

What each engine supports is listed in [docs/features/engines.md](docs/features/engines.md).

## Features

- **Connect safely.** Connect over SSH, through a SOCKS5/HTTP proxy, with TLS pinned to a
  certificate you trust, or with an AWS or Google cloud identity. Passwords stay in the OS
  credential store. An environment label (development, production and so on) colours each
  connection and asks before you run anything destructive. A connection can also be set to read-only.
- **Query editor.** Schema-aware completion, a formatter, script runs, Explain, saved snippets, a
  console and a history of every statement you have run.
- **One grid for everything.** Page through a table, filter and sort it, edit cells, insert and
  delete rows, look inside JSON, GeoJSON and binary values, and export to CSV, JSON or SQL.
- **Schema design.** Edit fields, indexes, foreign keys, partitions and comments. Edit the
  definitions of views, routines, triggers, sequences and events. Every change shows the exact
  statement it will run before you apply it.
- **ER diagram.** Draw a database as boxes and lines, arrange and annotate it, and export it. Drawing
  a line between two tables adds a real foreign key.
- **Operations.** Manage manual transactions, user accounts and privileges, the process list, live
  server charts and slow queries. Take backups and restore them, or run mysqldump, pg_dump and
  mongodump. Compare two tables and schedule jobs.
- **Buckets next to databases.** Browse an S3 bucket folder by folder, search it, view and edit an
  object's headers, ACL, tags and versions, and download in parallel with resume.
- **AI agents, read-only.** `vibe-db mcp` lets Claude and other MCP clients read the connections you
  allow, and nothing else.

<table>
  <tr>
    <td width="50%"><img src="docs/images/query.png" alt="A query tab with completion and a result grid"></td>
    <td width="50%"><img src="docs/images/diagram.png" alt="An ER diagram of a namespace"></td>
  </tr>
  <tr>
    <td align="center"><sub>Query tab: run a script and work with the results in the same grid</sub></td>
    <td align="center"><sub>Diagram: the boxes and lines are drawn from the live catalogue</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/images/designer.png" alt="The table designer in the light theme"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub>Table designer: fields, indexes and foreign keys, with every pending change listed before you save. Light and dark themes are both built in.</sub></td>
  </tr>
</table>

The full feature list is in [docs/features.md](docs/features.md).

## Install

Builds are on the [Releases](https://github.com/khanhsnd/vibe-db/releases/latest) page.

> [!NOTE]
> **The builds are not code-signed or notarized**, so each platform asks once before it runs an
> app from an unknown publisher. How a version is built and how the app updates itself is
> described in [docs/features/updates.md](docs/features/updates.md).

<details open>
<summary><b>Windows 10/11 (x64)</b></summary>

Download `vibe-db-<version>-windows-x64-setup.exe` and run it. When SmartScreen says *"Windows
protected your PC"*, choose **More info → Run anyway**. Later versions install themselves from
**Settings → Updates**.

**Portable, no installer:** download `vibe-db-<version>-windows-x64-portable.zip`, unzip it anywhere
(a USB stick works) and run `vibe-db.exe`. It needs no administrator rights and updates itself in
place. Connections, history
and settings are still kept in your user profile, not next to the exe. See
[the portable Windows build](docs/features/updates.md#the-portable-windows-build).

</details>

<details open>
<summary><b>macOS 12+ (Intel or Apple Silicon)</b></summary>

```sh
brew tap khanhsnd/vibe-db https://github.com/khanhsnd/vibe-db
brew install --cask khanhsnd/vibe-db/vibe-db
```

Or download `vibe-db-<version>-macos-universal.zip`, unzip it and move `vibe-db.app` to
`/Applications`. Gatekeeper blocks the first launch of a direct download. Open the app once with
**Open** from the Finder context menu, or clear the quarantine flag:

```sh
xattr -dr com.apple.quarantine /Applications/vibe-db.app
```

</details>

<details>
<summary><b>Linux (x64)</b></summary>

The archive contains a binary, not a package:

```sh
tar -xzf vibe-db-<version>-linux-x64.tar.gz
cd vibe-db-<version>-linux-x64
install -Dm755 vibe-db ~/.local/bin/vibe-db
install -Dm644 vibe-db.png ~/.local/share/icons/hicolor/512x512/apps/vibe-db.png
install -Dm644 vibe-db.desktop ~/.local/share/applications/vibe-db.desktop
```

`~/.local/bin` must be on `PATH`, because the desktop entry starts `vibe-db` by name. Three runtime
libraries are needed. On Debian or Ubuntu:

```sh
sudo apt-get install libgtk-3-0 libwebkit2gtk-4.0-37 gnome-keyring
```

The keyring is required: connection passwords are stored there, and the app never falls back to
writing them to disk.

> [!IMPORTANT]
> The published binary links against **WebKit2GTK 4.0**. Distributions that ship only 4.1, such as
> Ubuntu 24.04, need to build from source: `wails build -platform linux/amd64 -tags webkit2_41`.

</details>

## Use it from Claude (MCP)

`vibe-db mcp` runs the app without a window and speaks the Model Context Protocol over stdio. Once
it is registered, you can ask Claude something like *"use vibe-db to query the `orders` table on
Shop"* and get the rows back. The app does not need to be open.

1. In Vibe DB, open each connection an agent may use and tick **Let AI agents read this connection**
   on its **MCP** tab. This is off for every connection by default.
2. Register the program once. The **Copy** button on the MCP tab gives you the command for your
   install. With the default install locations:

   ```sh
   # Windows (installer). For the portable build, use the folder you unzipped vibe-db.exe into
   claude mcp add vibe-db -- "C:\Program Files\khanh\Vibe DB\vibe-db.exe" mcp
   # macOS
   claude mcp add vibe-db -- "/Applications/vibe-db.app/Contents/MacOS/vibe-db" mcp
   # Linux
   claude mcp add vibe-db -- "$HOME/.local/bin/vibe-db" mcp
   ```

   Other MCP clients (Claude Desktop, Cursor) use the same program with the argument `mcp`:

   ```json
   { "mcpServers": { "vibe-db": { "command": "/Applications/vibe-db.app/Contents/MacOS/vibe-db", "args": ["mcp"] } } }
   ```

   On Windows, write each backslash twice inside JSON
   (`"C:\\Program Files\\khanh\\Vibe DB\\vibe-db.exe"`).

> [!TIP]
> **An agent can only read.** Any statement that writes is refused before it reaches the server,
> even on a read & write connection. A query returns 100 rows unless the agent asks for more, up to
> 1,000. Passwords stay in the credential store and are never sent to the agent. Details are in
> [docs/features/mcp.md](docs/features/mcp.md).

## Build from source

```sh
go install github.com/wailsapp/wails/v2/cmd/wails@v2.13.0
wails doctor    # check the toolchain
wails dev       # development build with hot reload
wails build     # production build in build/bin/
go test ./...   # backend tests
```

Prerequisites, the full list of commands and how to drive the backend from a browser are in
[docs/development.md](docs/development.md).

| Layer | Choice |
|---|---|
| Shell | Wails v2.13 (Go host + the OS WebView) |
| Backend | Go 1.26 |
| Frontend | React 19, TypeScript, Vite 7 |
| Editor | CodeMirror 6 |
| Styling | Tailwind CSS v4 over CSS custom properties |
| State | Zustand |

## Documentation

| Document | Contents |
|---|---|
| [docs/features.md](docs/features.md) | Every feature, one file each under [docs/features/](docs/features/) |
| [docs/architecture.md](docs/architecture.md) | Layers, the one-way dependency rule, adding an engine |
| [docs/grid.md](docs/grid.md) | How the grid looks and behaves |
| [docs/editor.md](docs/editor.md) | CodeMirror setup, completion and colours |
| [docs/errors.md](docs/errors.md) | The error envelope and every error code |
| [docs/frontend.md](docs/frontend.md) | Path aliases, theme tokens, TypeScript and Zustand conventions |
| [docs/decisions.md](docs/decisions.md) | Deliberate choices that should not be "fixed" |
| [docs/memory.md](docs/memory.md) | Measured memory baselines |
| [docs/development.md](docs/development.md) | Toolchain, commands, testing against a real database |

## License

[MIT](LICENSE). What changed in each release is [CHANGELOG.md](CHANGELOG.md).
