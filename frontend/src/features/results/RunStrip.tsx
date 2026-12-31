import { BusyBar } from '@/shared/ui/BusyBar'
import { useQueriesStore } from '@/stores/queries'

/**
 * The strip a running statement draws, with how many of its rows have arrived. The count is read
 * here and not by the tab, because it moves twenty times a second and the editor and the grid under
 * it have no business being drawn again for that.
 */
export function RunStrip({ tabId }: { tabId: string }) {
  const startedAt = useQueriesStore((s) => s.arriving[tabId]?.startedAt)
  const fetched = useQueriesStore((s) => s.arriving[tabId]?.fetched)
  if (startedAt === undefined) return null

  return (
    <>
      <BusyBar label="Running…" since={startedAt} fetched={fetched} />
      <span aria-hidden className="run-edge" />
    </>
  )
}
