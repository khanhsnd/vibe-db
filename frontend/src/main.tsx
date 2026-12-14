import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { loadPrefs } from '@/bridge/prefs'
import '@/index.css'

const container = document.getElementById('root')
if (!container) throw new Error('#root missing from index.html')

// The stores read their preferences as their modules load, so the app is imported only once the
// preferences file has been read — see bridge/prefs.ts.
void loadPrefs().then(async () => {
  const [{ App }, { installRefreshKeys }, { installReopenKey }] = await Promise.all([
    import('@/app/App'),
    import('@/features/results/refreshKeys'),
    import('@/app/reopenKey'),
  ])

  installRefreshKeys()
  installReopenKey()

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
