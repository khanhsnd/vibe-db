//go:build !windows

package app

// FadesWholeWindow is false off Windows: macOS draws vibrancy and Linux a transparent window behind
// surfaces the page lets through.
func FadesWholeWindow() bool { return false }

// setWindowOpacity does nothing where a translucent window is a backdrop rather than a fade.
func setWindowOpacity(int) error { return nil }
