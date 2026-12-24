import { WindowSetDarkTheme, WindowSetLightTheme } from '@wailsjs/runtime/runtime'

/**
 * Tells the host which theme the app is in, for the one part of the window the page does not draw:
 * the title bar. Left alone it follows the *system's* theme, so a dark app on a light Windows wore a
 * white bar. Only Windows answers; on macOS the runtime's call does nothing.
 */
export function setTitleBarTheme(theme: 'dark' | 'light'): void {
  // Under a plain `pnpm dev` there is no Wails, and an unguarded call would take the window down.
  if (!('runtime' in globalThis)) return
  if (theme === 'dark') WindowSetDarkTheme()
  else WindowSetLightTheme()
}
