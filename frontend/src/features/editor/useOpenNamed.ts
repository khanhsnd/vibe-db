import { useCallback } from 'react'

import { engineInfo } from '@/bridge/connections'
import type { ScriptName } from '@/bridge/query'
import { namespaceKey, useConnectionsStore } from '@/stores/connections'
import { useTabsStore, type QueryTab } from '@/stores/tabs'

import { tableOf } from './names'
import type { QuerySchema } from './sqlLanguage'

/**
 * Opens what a name in the script stands for: a table's designer, or a view's definition where the
 * engine keeps one, which is the same tab the tree opens for each.
 */
export function useOpenNamed(tab: QueryTab, engine: string, schema: QuerySchema) {
  const openDesign = useTabsStore((s) => s.openDesign)
  const openSource = useTabsStore((s) => s.openSource)
  const { profileId, namespace: current } = tab
  const { hasSchemas, hasSource } = engineInfo(engine)

  return useCallback(
    (name: ScriptName) => {
      const found = tableOf(name, schema, current, hasSchemas)
      if (found === null) return
      const { namespace, table } = found

      const held = useConnectionsStore.getState().objects[namespaceKey(profileId, namespace)]
      const kind = held?.views?.includes(table)
        ? 'view'
        : held?.materializedViews?.includes(table)
          ? 'materializedView'
          : null

      if (kind !== null && hasSource) {
        openSource({ profileId, namespace, ref: { kind, name: table, arguments: '', table: '' } })
      } else {
        openDesign({ profileId, namespace, table })
      }
    },
    [profileId, current, hasSchemas, hasSource, schema, openDesign, openSource],
  )
}
