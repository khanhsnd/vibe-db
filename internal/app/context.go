package app

import (
	"context"
	"time"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// apiContext holds the startup context that bound methods derive their deadlines
// from. Wails v2 cannot inject a context.Context into a bound method without
// exposing it as a JavaScript argument, so every API embeds this instead.
type apiContext struct {
	ctx context.Context
	// emit pushes an event at the window. It is a field because the runtime's own ends the process
	// where there is no window behind the context, which is every test.
	emit func(ctx context.Context, name string, data ...any)
}

func newAPIContext() apiContext {
	return apiContext{ctx: context.Background(), emit: wailsruntime.EventsEmit}
}

func (a *apiContext) useContext(ctx context.Context) {
	a.ctx = ctx
}

func (a *apiContext) withTimeout(timeout time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(a.ctx, timeout)
}
