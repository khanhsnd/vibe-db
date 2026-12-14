import { inDialog } from '@/features/results/refreshKeys'
import { useTabsStore } from '@/stores/tabs'

/**
 * `Ctrl`+`Shift`+`T` (`⌘`+`Shift`+`T`) opens the query tab closed last, as it reopens a closed tab in
 * every browser — see docs/features/closed-tabs.md. It listens on the capture phase so the editor,
 * which has focus while a reader is writing, never sees the key first; and like every other key of
 * the window it does nothing from inside an open dialog.
 */
function onKeyDown(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return
  if (event.code !== 'KeyT') return

  event.preventDefault()
  event.stopPropagation()
  if (event.repeat || inDialog()) return
  useTabsStore.getState().reopenClosed()
}

let installed = false

/** Called once at startup, beside the refresh keys. */
export function installReopenKey() {
  if (installed) return
  installed = true
  window.addEventListener('keydown', onKeyDown, true)
}
