import { engineInfo, environmentInfo } from '@/bridge/connections'
import { providerInfo } from '@/bridge/objects'

import type { ConnectionStatus, TreeNode } from './tree'

export const STATUS_WORDS: Record<ConnectionStatus, string> = {
  idle: 'Not connected',
  connecting: 'Connecting…',
  connected: 'Connected',
  lost: 'Connection lost',
  error: 'Failed to connect',
}

/**
 * A connection (or a store) in one line — its **name** first, then what it speaks, its environment
 * and whether it is open: `orders-db · MySQL · Production · Connected`. It is what a tile, a tree
 * row and a heading say about one when the name is not otherwise on screen, so a chip and a dot
 * never answer a hover with the engine's name alone.
 */
export function connectionSummary(node: TreeNode): string {
  const env = environmentInfo(node.environment ?? '')
  const kind =
    node.kind === 'store' ? providerInfo(node.provider ?? '').label : engineInfo(node.engine ?? '').label
  return [node.label, kind, env.value !== '' ? env.label : '', STATUS_WORDS[node.status ?? 'idle']]
    .filter((part) => part !== '')
    .join(' · ')
}
