import { useTabsStore } from '@/stores/tabs'

/** Where the light stands for the tabs in turn, so moving along the strip moves it. */
const PLACES = ['translate(-7%, 5%)', 'translate(3%, -8%)', 'translate(10%, 4%)', 'translate(-1%, 9%)']

/**
 * The light behind the window's cards. It is one painted layer moved by its transform and it stands
 * still between tabs, so an idle window draws nothing.
 */
export function AmbientLight() {
  const at = useTabsStore((s) => s.tabs.findIndex((tab) => tab.id === s.activeId))

  return (
    <div
      aria-hidden
      className="ambient-light pointer-events-none absolute -inset-1/4 -z-10"
      style={{ transform: PLACES[Math.max(0, at) % PLACES.length] }}
    />
  )
}
