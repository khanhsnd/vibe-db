import { namespaceOf, type Namespace, type TableSchema } from '@/bridge/connections'
import type { ScriptName } from '@/bridge/query'

import type { QuerySchema } from './sqlLanguage'

/** A name the catalogue has not got, said under the name itself. It never stops a run. */
export interface NameWarning {
  start: number
  end: number
  message: string
  /** What is missing rather than where, so that the same finding is known again as the text moves. */
  key: string
}

/**
 * Which names of a script the catalogue does not hold.
 *
 * What each name *stands for* is the driver's reading and nothing here re-derives it; this only looks
 * it up in the tables completion already offers. **A namespace nobody has read proves nothing**, and
 * neither does an empty one, that being what an unread one looks like — so both are silence.
 */
export function unknownNames(
  names: readonly ScriptName[],
  schema: QuerySchema,
  current: Namespace,
  hasSchemas: boolean,
): NameWarning[] {
  const read = catalogue(schema, current, hasSchemas)

  return names.flatMap((name) => {
    const at = folded(name.namespace)
    const { tables } = read(name.namespace)
    if (tables.length === 0) return []

    const table = tables.find((one) => folded(one.name) === folded(name.table))
    const key = [at, name.table, name.column].join('\n')
    const place = { start: name.start, end: name.end, key }

    if (name.column === '') {
      if (table !== undefined || name.elsewhere) return []
      const where = name.namespace || (hasSchemas ? current.schema : current.database)
      const near = nearest(name.table, tables.map((one) => one.name))
      return [{ ...place, message: `No table “${name.table}” in ${where}.${hint(near)}` }]
    }

    if (table === undefined || table.columns.some((one) => folded(one) === folded(name.column))) {
      return []
    }
    const near = nearest(name.column, table.columns)
    return [{ ...place, message: `No column “${name.column}” in ${table.name}.${hint(near)}` }]
  })
}

/** The table a name leads to, spelled as the catalogue spells it, or null where it holds none. */
export function tableOf(
  name: ScriptName,
  schema: QuerySchema,
  current: Namespace,
  hasSchemas: boolean,
): { namespace: Namespace; table: string } | null {
  const { namespace, tables } = catalogue(schema, current, hasSchemas)(name.namespace)
  const table = tables.find((one) => folded(one.name) === folded(name.table))
  return table === undefined ? null : { namespace, table: table.name }
}

/** Reads a script's own word for a namespace, nothing meaning the one the tab is pointed at. */
function catalogue(schema: QuerySchema, current: Namespace, hasSchemas: boolean) {
  const own = folded(hasSchemas ? current.schema : current.database)
  const siblings = new Map(
    Object.entries(schema.qualified).map(([name, tables]) => [folded(name), { name, tables }]),
  )

  return (written: string): { namespace: Namespace; tables: readonly TableSchema[] } => {
    const at = folded(written)
    if (at === '' || at === own) return { namespace: current, tables: schema.tables }

    const sibling = siblings.get(at)
    if (sibling === undefined) return { namespace: current, tables: [] }
    return {
      namespace: hasSchemas ? namespaceOf(current.database, sibling.name) : namespaceOf(sibling.name),
      tables: sibling.tables,
    }
  }
}

const hint = (near: string | null) => (near === null ? '' : ` Did you mean ${near}?`)

/**
 * How two names are compared: blind to case and to accents, as MySQL's own collation is. That is
 * looser than the engines that fold, and errs towards saying nothing.
 */
const folded = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The name closest to a mistyped one, where one is close enough to be what was meant. */
export function nearest(name: string, among: readonly string[]): string | null {
  const typed = folded(name)
  let best: string | null = null
  // A third of the name, and at least one letter: past that it is another word.
  let least = Math.max(1, Math.floor(typed.length / 3)) + 1

  for (const one of among) {
    const held = folded(one)
    if (Math.abs(held.length - typed.length) >= least) continue
    const apart = distance(typed, held)
    if (apart < least) {
      least = apart
      best = one
    }
  }
  return best
}

/** How many letters to add, drop, change or swap with their neighbour to make one name the other. */
function distance(a: string, b: string): number {
  let before: number[] = []
  let above = Array.from({ length: b.length + 1 }, (_, at) => at)

  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      let cost = Math.min(
        (above[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (above[j - 1] ?? 0) + (same ? 0 : 1),
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cost = Math.min(cost, (before[j - 2] ?? 0) + 1)
      }
      row.push(cost)
    }
    before = above
    above = row
  }
  return above[b.length] ?? 0
}
