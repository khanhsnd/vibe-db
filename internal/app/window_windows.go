package app

import (
	"errors"
	"unsafe"

	"golang.org/x/sys/windows"
)

// acrylicBuild is the first Windows build that draws a system backdrop (Acrylic, Mica) behind a
// window — Windows 11 22H2. Before it the host falls back to an undocumented blur that on Windows 10
// mostly draws nothing at all, which is why a window there fades whole instead.
const acrylicBuild = 22621

// FadesWholeWindow says whether a translucent window is the whole window drawn at an opacity rather
// than a blurred backdrop behind see-through surfaces: true on Windows before 11 22H2.
func FadesWholeWindow() bool {
	return windows.RtlGetVersion().BuildNumber < acrylicBuild
}

var (
	user32                     = windows.NewLazySystemDLL("user32.dll")
	procGetWindowLongPtr       = user32.NewProc("GetWindowLongPtrW")
	procSetWindowLongPtr       = user32.NewProc("SetWindowLongPtrW")
	procSetLayeredWindowAttrib = user32.NewProc("SetLayeredWindowAttributes")
)

const (
	gwlExStyle    = ^uintptr(19) // GWL_EXSTYLE, -20
	wsExLayered   = 0x00080000
	lwaAlpha      = 0x00000002
	wailsClass    = "wailsWindow"
	classNameSize = 64
)

// errNoWindow is a window that is not up yet, which only a call made before the page has loaded
// could meet.
var errNoWindow = errors.New("the application window was not found")

// setWindowOpacity draws the whole window — its frame, its page and every child — at `percent`.
// At 100 the window stops being layered, so an opaque window costs nothing extra to draw.
func setWindowOpacity(percent int) error {
	hwnd := ownWindow()
	if hwnd == 0 {
		return errNoWindow
	}
	style, _, _ := procGetWindowLongPtr.Call(uintptr(hwnd), gwlExStyle)
	if percent >= 100 {
		if style&wsExLayered != 0 {
			procSetWindowLongPtr.Call(uintptr(hwnd), gwlExStyle, style&^wsExLayered)
		}
		return nil
	}
	if style&wsExLayered == 0 {
		procSetWindowLongPtr.Call(uintptr(hwnd), gwlExStyle, style|wsExLayered)
	}
	alpha := uintptr(percent * 255 / 100)
	if ok, _, err := procSetLayeredWindowAttrib.Call(uintptr(hwnd), 0, alpha, lwaAlpha); ok == 0 {
		return err
	}
	return nil
}

// ownWindow finds this process's top-level Wails window. The host does not hand its handle out, so
// it is looked for by the class the host registers it under.
func ownWindow() windows.HWND {
	pid := windows.GetCurrentProcessId()
	var found windows.HWND
	callback := windows.NewCallback(func(hwnd windows.HWND, _ uintptr) uintptr {
		var owner uint32
		if _, err := windows.GetWindowThreadProcessId(hwnd, &owner); err != nil || owner != pid {
			return 1
		}
		buf := make([]uint16, classNameSize)
		n, err := windows.GetClassName(hwnd, &buf[0], classNameSize)
		if err != nil || windows.UTF16ToString(buf[:n]) != wailsClass {
			return 1
		}
		found = hwnd
		return 0
	})
	_ = windows.EnumWindows(callback, unsafe.Pointer(nil))
	return found
}
