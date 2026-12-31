/** How long after a press a dialog may still be said to have come from it. */
const FRESH_MS = 700

let last = { x: 0, y: 0, at: -Infinity }

// The capture phase, so a control that stops its own click is still heard.
window.addEventListener(
  'click',
  (event) => {
    // A press from the keyboard has no pointer, so the control it landed on stands for one.
    const box =
      event.detail === 0 && event.target instanceof Element
        ? event.target.getBoundingClientRect()
        : null

    last = {
      x: box ? box.x + box.width / 2 : event.clientX,
      y: box ? box.y + box.height / 2 : event.clientY,
      at: performance.now(),
    }
  },
  true,
)

/** The last thing pressed, or null where whatever is opening was not opened by a press. */
export function pressOrigin(): { x: number; y: number } | null {
  return performance.now() - last.at < FRESH_MS ? { x: last.x, y: last.y } : null
}
