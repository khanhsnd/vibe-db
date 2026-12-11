import type { Profile } from '@/bridge/connections'
import type { Store } from '@/bridge/objects'
import type { Tab } from '@/stores/tabs'

/** What a tab's strip and the context line under it say about the connection the tab is on. */
export interface TabConnection {
  id: string
  name: string
  environment: string
  /** The reader's own mark — see `ConnectionColour` — or `''` for none. */
  colour: string
}

/**
 * The connection a tab is on, whichever of the two kinds it is: a bucket tab names an object store,
 * whose profile is in a store of its own, and every other tab a database connection. A tab on no
 * connection at all — the History Log, Automation — answers `null`, and so does one whose profile
 * has been deleted since.
 */
export function tabConnection(tab: Tab, profiles: Profile[], stores: Store[]): TabConnection | null {
  if (tab.profileId === '') return null
  const found =
    tab.kind === 'bucket'
      ? stores.find((one) => one.id === tab.profileId)
      : profiles.find((one) => one.id === tab.profileId)
  if (!found) return null
  return { id: found.id, name: found.name, environment: found.environment, colour: found.colour }
}

/**
 * The titles held by tabs on **more than one** connection — two `users` tabs, one on the laptop and
 * one on production. Those are the tabs that say which connection they are on in the strip itself,
 * since a strip with room for a title alone draws them as one tab. A title held twice on one
 * connection is not here: the namespace beside it already tells those apart.
 */
export function titlesOnSeveralConnections(tabs: Tab[]): Set<string> {
  const seen = new Map<string, string>()
  const several = new Set<string>()
  for (const tab of tabs) {
    if (tab.profileId === '') continue
    const first = seen.get(tab.title)
    if (first === undefined) seen.set(tab.title, tab.profileId)
    else if (first !== tab.profileId) several.add(tab.title)
  }
  return several
}
