# Application updates and releases

Vibe DB has one release source and three installation paths:

| Platform | Distribution | Update action |
| --- | --- | --- |
| Windows 10/11 x64 | NSIS installer from this repository's Releases | The [update button](#the-update-button) downloads the next installer and restarts into it |
| Windows 10/11 x64, portable | ZIP holding `vibe-db.exe` alone, from Releases | Replace the exe by hand with the next ZIP's |
| macOS 12+ Intel/Apple Silicon | ZIP from Releases, or the Cask in `Casks/vibe-db.rb` here | Homebrew runs `brew upgrade --cask vibe-db`; a direct download is replaced manually |
| Linux x64 | `.tar.gz` from Releases | The [update button](#the-update-button) opens the release page; the archive is unpacked over the previous copy |

The source repository is public, so the releases and the Homebrew Cask live in it and the workflow
needs nothing but the built-in `GITHUB_TOKEN`. No database profiles, secrets or history are stored
inside the installed application directory, so installing a new version does not migrate or remove
them.

The Cask is in this repository rather than in a `homebrew-*` one, so tapping it names the URL:

```sh
brew tap khanhsnd/vibe-db https://github.com/khanhsnd/vibe-db
brew install --cask khanhsnd/vibe-db/vibe-db
```

## Moving off the two old repositories

Up to `1.2.2` the source was private, and releases went to `khanhsnd/vibe-db-releases` and the Cask to
`khanhsnd/homebrew-tap`, both written with the `RELEASES_TOKEN` secret. **A copy built before the move
still asks `vibe-db-releases` for its update**, and a Homebrew install still reads `homebrew-tap`, so
the release workflow's `legacy` job keeps mirroring each release to both while that secret exists —
the release itself and a Cask pointing at the ZIP here. Once the installs that matter run a version
built after the move:

1. Delete the `RELEASES_TOKEN` Actions secret. The `legacy` job then skips every step.
2. Delete `khanhsnd/vibe-db-releases` and `khanhsnd/homebrew-tap`, and the token itself.
3. A Homebrew user re-taps once: `brew untap khanhsnd/tap`, then the two commands above.

A copy that was never updated past the move has to be replaced by hand after step 2.

## The portable Windows build

`vibe-db-<version>-windows-x64-portable.zip` holds the very `vibe-db.exe` the installer copies into
Program Files — a Wails binary is self-contained, with the frontend embedded in it, so the installer
adds only a Start-menu entry, an uninstaller and an elevation prompt. Unzipped anywhere, it runs as it
is, without administrator rights. It still needs the WebView2 runtime, which Windows 11 and an
up-to-date Windows 10 already have; where it is missing, the installer is the build that fetches it.

Portable means *no installation*, not *no trace*: profiles, history, snippets and the window's own
[preferences](../frontend.md#where-a-preference-is-kept) live in the user's configuration directory
(`%APPDATA%\vibe-db`) and secrets in Windows Credential Manager, exactly as for an installed copy, so
the two share them — and a portable copy renamed or moved to another folder still finds them all. The update button in a portable copy still offers the installer; a reader who
wants to stay portable downloads the next ZIP and replaces the exe instead.

## What Settings → Updates checks

A check asks the release source for its latest version and is given thirty seconds. Installing is
given **fifteen minutes**, because it downloads the installer as well and a slow line takes minutes
over that; what is held to thirty seconds there is how long a server may take to *start* answering.
The installer is compared with the release's `checksums.txt` before it is started, which proves the
download arrived whole — it is not a signature, so it proves nothing about who published the release.

## Publishing a version

Use a three-part semantic version. First rename the `Unreleased` section of
[CHANGELOG.md](../../CHANGELOG.md) to that version and commit it — that section is the release's
notes, and the publish job fails on a version the changelog has no section for. Then push a tag:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

Where a tag cannot be pushed, run the **Release** workflow from the Actions tab on `master` with the
tag as its `version` input (`v1.0.0`); the publish job creates that tag on the commit it built.

The workflow builds a Windows x64 NSIS installer and a portable Windows ZIP, a universal macOS app and a Linux x64 archive, computes
SHA-256 checksums, publishes the assets as a release of this repository with that version's changelog section
as its notes, and commits the updated `Casks/vibe-db.rb` to `master`.
**Nothing is published until the tests pass**: the whole of [CI](../development.md#what-ci-runs) runs over
the same commit beside the builds, and a red one leaves no release, no tag from a manual run and no Cask.
A release is not complete until every publish job is green.

What a reader does with those assets is the Install section of [the README](../../README.md#install).
A Homebrew install is updated with:

```sh
brew upgrade --cask vibe-db
```

## The update button

**The app checks by itself**, when it opens and every six hours after, and draws a button at the
right of the command bar (`UpdateButton`) only while a different version is published. Nothing is drawn
otherwise, and a check nobody asked for fails silently. The same button is in Options → Updates, beside
`Check for updates`, which does say why it failed; both read `stores/updates.ts`, so a download started
in one is the download the other shows.

| The button says | Pressing it |
| --- | --- |
| `Update to 1.13.0` | Windows: downloads the installer and checks it against `checksums.txt`. macOS and Linux: opens the release page |
| `Downloading…` | Nothing, until it is done |
| `Update failed, retry` | Downloads again; the reason is in the hover and in Options → Updates |
| `Restart to update` | Closes the app, installs, and opens the new version |

**Which release is the latest is read from `github.com`, not from `api.github.com`**: the app follows the
latest-release page to the tag it redirects to. The API allows an anonymous caller 60 requests an hour
for each address, an office behind one address shares them, and the check failed there with a 403 while
the same release opened in a browser. An asset's address is spelled from the tag, so **the names
`release.yml` publishes are a contract with every installed copy**.

**A release is an update when its version is not the one running — not when it is a higher one.** The
release channel decides which version this app is meant to be on, so a version line corrected downwards
is offered like any other release instead of stranding every copy built from the mistake. What GitHub
calls the latest release is the one published most recently rather than the highest tag, which is the
same rule read from the other end. Builds before `0.1.8` accepted a higher version only, so a copy
installed from one of those has to be replaced by hand once.

**Restarting runs the installer silently, into the directory the app is running from** (`/S /RESTART
/D=…`, answered by `build/windows/installer/project.nsi`). Its checksum is checked again first, because
it has been waiting in a directory any program can write to and is about to run as administrator. That
manifest requests administrator, which `CreateProcess` refuses outright, so it is started through the
shell: Windows shows its elevation prompt, and declining it leaves the app open with the button still
there. The installer waits up to 20 seconds for the app to close; if another copy still holds the file —
a [`vibe-db mcp`](mcp.md) an agent is running — that one is renamed to `vibe-db.exe.old` and carries on.
Restarting closes the window as its own close button does, so an open transaction is rolled back. An
installer downloaded and never run is removed when the app closes. A portable copy, which has no
`uninstall.exe` beside it, gets the installer's wizard instead.

macOS only displays the Homebrew command or the release page because this project has no Apple Developer
certificate or notarization; Gatekeeper may require the first launch to be confirmed manually. Linux
only displays the release page: the archive holds a binary rather than a package, so where the previous
copy lives is the reader's business and not this app's to guess.

**Nothing published here is signed.** The Windows installer carries no Authenticode signature, so
Defender SmartScreen shows *"Windows protected your PC"* on a freshly downloaded build until the reader
chooses **More info → Run anyway**. That is the absence of a code-signing certificate, not a fault in the
build — see [Why Windows warns](#why-windows-warns).

## Why Windows warns

Two different Windows dialogs appear around an install, and they have different causes:

| Dialog | Cause | What removes it |
| --- | --- | --- |
| *"Windows protected your PC" — Unknown publisher* | Defender SmartScreen: the downloaded file carries the Mark of the Web and the binary has no Authenticode signature and no download reputation | An OV or EV code-signing certificate, `signtool sign /fd sha256 /tr <timestamp server> /td sha256` over the installer **and** the packaged `vibe-db.exe` |
| *User Account Control — Do you want to allow this app to make changes?* | The NSIS installer's manifest requests administrator, deliberately | Nothing; it is the elevation prompt an installer is supposed to raise |

An **OV** certificate still starts with no reputation, so SmartScreen may keep warning until enough
copies of that signature have been downloaded; an **EV** certificate is trusted immediately. Neither is
free, and neither is set up in this repository — there is no signing step in `.github/workflows/release.yml`
and no certificate in the Actions secrets.

## Local verification

The Wails v2 CLI supports the NSIS installer and universal macOS target:

```powershell
wails build -platform windows/amd64 -nsis
```

```sh
wails build -platform darwin/universal
ditto -c -k --sequesterRsrc --keepParent build/bin/vibe-db.app vibe-db.zip
```

```sh
wails build -platform linux/amd64
tar -czf vibe-db-linux-x64.tar.gz -C build/bin vibe-db
```

The Linux build needs GTK 3 and WebKit2GTK headers present — `libgtk-3-dev libwebkit2gtk-4.0-dev` on
Ubuntu 22.04, which is the runner the release job uses so the binary keeps that glibc floor. A
distribution carrying only WebKit2GTK 4.1 needs `wails build -tags webkit2_41` instead.

Run `go test ./...` before tagging. The updater logic is covered by focused tests in
`internal/update/service_test.go`.
