import { useEffect, useMemo, useRef } from 'react'

const NEW_FOR_MS = 400
const NONE: ReadonlySet<string> = new Set()

/**
 * Which rows of a list were not in it a moment ago — what a folder that has just been opened put
 * there. They stop being new after `NEW_FOR_MS`, since a virtual list also mounts a row by being
 * scrolled to it, and the first list there is has nothing new in it.
 */
export function useNewRows(ids: readonly string[]): ReadonlySet<string> {
  const known = useRef<ReadonlySet<string> | null>(null)

  const added = useMemo(() => {
    const before = known.current
    return {
      ids: before === null ? NONE : new Set(ids.filter((id) => !before.has(id))),
      at: performance.now(),
    }
  }, [ids])

  useEffect(() => {
    known.current = new Set(ids)
  }, [ids])

  return performance.now() - added.at < NEW_FOR_MS ? added.ids : NONE
}
