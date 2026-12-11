import { useEffect } from 'react'

import { onConnectionTrouble } from '@/bridge/errors'
import { useConnectionsStore } from '@/stores/connections'

/** How often every open connection is asked whether its server still answers. */
const EVERY_MS = 15_000

/**
 * Keeps each open connection's status honest. A session is opened once and the server can go away
 * at any moment after — the network drops, the laptop sleeps, the server restarts — and nothing
 * else in the window would notice until somebody ran something. So every open connection is
 * **pinged**: on a clock, when the window comes back into focus or back online, and at once
 * whenever a bound call fails the way a vanished server makes it fail (`onConnectionTrouble`).
 *
 * A ping that fails marks the connection `lost`; one that answers marks it `connected` again, so a
 * server that comes back is shown as back without the reader reconnecting. Nothing is reconnected
 * here and no session is closed: the pool under a session dials afresh on the next statement.
 */
export function useConnectionWatch() {
  useEffect(() => {
    let running = false

    const check = async () => {
      if (running) return
      running = true
      try {
        const { sessions, checkLive } = useConnectionsStore.getState()
        await Promise.all(Object.keys(sessions).map((profileId) => checkLive(profileId)))
      } finally {
        running = false
      }
    }

    const tick = () => void check()
    const timer = window.setInterval(tick, EVERY_MS)
    window.addEventListener('focus', tick)
    window.addEventListener('online', tick)
    window.addEventListener('offline', tick)
    const stop = onConnectionTrouble(tick)

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
      window.removeEventListener('online', tick)
      window.removeEventListener('offline', tick)
      stop()
    }
  }, [])
}
