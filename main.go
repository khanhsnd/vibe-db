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
	"github.com/wailsapp/wails/v2/pkg/options/linux"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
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

	// A translucent window is the platform's own backdrop — Acrylic on Windows 11, vibrancy on macOS —
	// behind a page whose surfaces let it through; how much they do is Options' opacity, which the
	// page applies at once. Whether the window is see-through at all is fixed when it is created, so
	// it is read here and changing it takes a restart — see docs/features/layouts.md.
	// Where there is no backdrop to show through — Windows 10 — the window fades whole instead, which
	// the page asks for at once (`SystemAPI.SetWindowOpacity`) and is no business of the window's
	// creation: created translucent there, the host's fallback blur would draw nothing at all.
	translucent := app.Translucent() && !app.FadesWholeWindow()
	background := &options.RGBA{R: 0x0F, G: 0x11, B: 0x15, A: 1}
	if translucent {
		background = &options.RGBA{R: 0, G: 0, B: 0, A: 0}
	}

	err = wails.Run(&options.App{
		Title:            "Vibe DB",
		Width:            1280,
		Height:           820,
		MinWidth:         900,
		MinHeight:        560,
		AssetServer:      &assetserver.Options{Assets: assets},
		BackgroundColour: background,
		Windows: &windows.Options{
			WebviewIsTransparent: translucent,
			WindowIsTranslucent:  translucent,
			BackdropType:         backdrop(translucent),
		},
		Mac: &mac.Options{
			WebviewIsTransparent: translucent,
			WindowIsTranslucent:  translucent,
		},
		Linux: &linux.Options{WindowIsTranslucent: translucent},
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

// backdrop is Acrylic for a translucent window — the one of Windows 11's three that blurs what is
// behind the window rather than tinting it with the wallpaper — and the system's own otherwise.
func backdrop(translucent bool) windows.BackdropType {
	if translucent {
		return windows.Acrylic
	}
	return windows.Auto
}
