/** Whether the window moves: as the system asks, or always, or never, whatever the system says. */
export type Motion = 'system' | 'on' | 'off'

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)')

let picked: Motion = 'system'

/**
 * Puts a pick in force as `data-motion` on the root element, which is the one thing the stylesheet
 * and `isMoving` read. Windows asks for reduced motion on behalf of everybody who turned its
 * animation effects off, so `system` is the default and `on` is how a reader overrules it here alone.
 */
export function applyMotion(motion: Motion) {
  picked = motion
  const moving = motion === 'on' || (motion === 'system' && !REDUCED.matches)
  document.documentElement.dataset.motion = moving ? 'on' : 'off'
}

REDUCED.addEventListener('change', () => applyMotion(picked))

/** For the few movements a stylesheet cannot make, because they depend on where something was. */
export const isMoving = () => document.documentElement.dataset.motion === 'on'
