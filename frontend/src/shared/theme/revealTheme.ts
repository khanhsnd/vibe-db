import { flushSync } from 'react-dom'

import { isMoving } from './motion'
import { pressOrigin } from '../ui/pressOrigin'

const REVEAL_MS = 600

/**
 * Changes the theme as a circle opening from whatever was pressed. The browser takes a picture of the
 * window before and after `change` and only the circle over the second one moves, so what is under it
 * is never drawn half in each theme.
 */
export function revealTheme(change: () => void) {
  if (!isMoving() || !('startViewTransition' in document)) {
    change()
    return
  }

  const { x, y } = pressOrigin() ?? { x: window.innerWidth / 2, y: 0 }
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  // Flushed, or the picture of *after* would be taken before React had drawn it.
  document
    .startViewTransition(() => flushSync(change))
    .ready.then(() =>
      document.documentElement.animate(
        {
          clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`],
        },
        {
          duration: REVEAL_MS,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    // A transition the browser skipped has still changed the theme.
    .catch(() => {})
}
