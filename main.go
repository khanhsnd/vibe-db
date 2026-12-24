package main

import (
	"context"
	"embed"
	"log"
	"os"

	"github.com/khanhsnd/vibe-db/internal/app"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

// version is set by the release workflow with -ldflags. A checkout stays a development build so it
// cannot accidentally offer an update while somebody is working in it.
var version = "dev"

func main() {
	application, err := app.New(version)
	if err != nil {
		log.Fatalf("vibe-db: %v", err)
	}

	// `vibe-db mcp` is the same app with no window: an AI agent's client starts it and speaks to it
	// over stdin and stdout, so the log goes to stderr and nothing else may print — see
	// docs/features/mcp.md.
	if len(os.Args) > 1 && os.Args[1] == "mcp" {
		if err := application.ServeMCP(context.Background(), os.Stdin, os.Stdout); err != nil {
			log.Fatalf("vibe-db mcp: %v", err)
		}
		return
	}

	err = wails.Run(&options.App{
		Title:            "Vibe DB",
		Width:            1280,
		Height:           820,
		MinWidth:         900,
		MinHeight:        560,
		AssetServer:      &assetserver.Options{Assets: assets},
		BackgroundColour: &options.RGBA{R: 0x0F, G: 0x11, B: 0x15, A: 1},
		// The title bar opens dark for the reason the background does: it is what index.html starts in.
		// The frontend sets it to the reader's theme once the settings are read — bridge/window.ts.
		// Naming any option here turns zooming off unless it is asked for, so it is asked for.
		Windows: &windows.Options{Theme: windows.Dark, IsZoomControlEnabled: true},
		// A file dropped on a bucket is uploaded, so the window has to hand over the **paths** of what
		// was let go rather than a `File` the webview would have to read: that is the whole reason a
		// drop can be an upload at all, an object's bytes never crossing the bridge. Registering the
		// listeners is also what stops the webview doing what a browser does with a dropped file —
		// navigate to it, taking the app off the screen — which is why `bridge/filedrop.ts` registers
		// at startup and not when a bucket is opened.
		DragAndDrop: &options.DragAndDrop{EnableFileDrop: true},
		OnStartup:   application.Startup,
		OnShutdown:  application.Shutdown,
		Bind:        application.Bindings(),
	})
	if err != nil {
		log.Fatalf("vibe-db: %v", err)
	}
}
