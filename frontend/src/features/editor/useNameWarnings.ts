import { useEffect, useMemo, useState } from 'react'

import { namespaceOf, type Namespace } from '@/bridge/connections'
import type { ScriptReview } from '@/bridge/query'
import { useConnectionsStore } from '@/stores/connections'
import { useTransactionsStore } from '@/stores/transactions'

import { unknownColumns, unknownNames, type NameWarning } from './names'
import type { QuerySchema } from './sqlLanguage'

/**
 * How long a name has to have stood before it is called unknown, on top of the review's own wait.
 * Every name is an unknown one until its last letter, and a mark that is under the text the whole
 * time it is being typed is one the reader stops seeing.
 */
const STANDING_MS = 700

/** How old what completion read may be before it is read again rather than believed. */
const BELIEVED_MS = 10_000

/** How often a name still called unknown is asked after again, a table being made elsewhere any time. */
const RECHECK_MS = 60_000

const NONE: NameWarning[] = []

/**
 * The names in the editor the catalogue has not got.
 *
 * **Nothing is called unknown on an old reading.** The tables are cached, and a migration run outside
 * this app since would make every name it added look like a mistake — so a name about to be reported
 * has its namespace read again first, and one still standing is asked after once a minute. Inside an
 * open transaction nothing is said at all: a table made there is on that connection alone, and the
 * catalogue is read on another.
 */
export function useNameWarnings(
  sessionId: string | null,
  profileId: string,
  current: Namespace,
  hasSchemas: boolean,
  { names, bare }: ScriptReview,
  schema: QuerySchema,
): NameWarning[] {
  const freshen = useConnectionsStore((s) => s.freshenTableSchemas)
  const inTransaction = useTransactionsStore((s) => sessionId !== null && s.open[sessionId] === true)
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(() => new Set())

  const found = useMemo(
    () =>
      inTransaction
        ? NONE
        : [
            ...unknownNames(names, schema, current, hasSchemas),
            ...unknownColumns(bare, schema, current, hasSchemas),
          ].sort((a, b) => a.start - b.start),
    [inTransaction, names, bare, schema, current, hasSchemas],
  )

  // What is new to report, as text: the offsets of a finding move with every keystroke and are not a
  // reason to start its wait again.
  const pending = [...new Set(found.map((one) => one.key))]
    .filter((key) => !confirmed.has(key))
    .join('\0')

  useEffect(() => {
    if (pending === '') return
    const keys = pending.split('\0')
    let live = true

    const timer = setTimeout(() => {
      const read = new Set(
        found.filter((one) => keys.includes(one.key)).flatMap((one) => one.namespaces),
      )
      const namespaces = [...read].map((name) => {
        if (name === '') return current
        // The keys are folded for comparing; the catalogue is asked by the name it gave.
        const written = Object.keys(schema.qualified).find((one) => one.toLowerCase() === name)
        if (written === undefined) return current
        return hasSchemas ? namespaceOf(current.database, written) : namespaceOf(written)
      })
      void Promise.all(namespaces.map((ns) => freshen(profileId, ns, BELIEVED_MS))).then(() => {
        // A reading that changed the answer has already changed `found`, which is what is drawn.
        if (live) setConfirmed((was) => new Set([...was, ...keys]))
      })
    }, STANDING_MS)

    return () => {
      live = false
      clearTimeout(timer)
    }
    // `found` and `schema` are left out on purpose: `pending` is all of the first a wait depends on,
    // and the second is what the re-read replaces — a wait restarted by its
    // own answer would never end on a server slower than the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, profileId, current, hasSchemas, freshen])

  const shown = useMemo(
    () => found.filter((one) => confirmed.has(one.key)),
    [found, confirmed],
  )

  const standing = shown.length > 0
  useEffect(() => {
    if (!standing) return
    const timer = setInterval(() => void freshen(profileId, current, RECHECK_MS / 2), RECHECK_MS)
    return () => clearInterval(timer)
  }, [standing, freshen, profileId, current])

  return shown
}
