import * as api from '@wailsjs/go/app/ConnectionAPI'

import { call } from './errors'
import type { Cell } from './tables'

/**
 * The end of a value the backend kept: the front of the text, then which one it is and how many
 * bytes the whole of it takes. `internal/longvalue` writes this and is the only thing that resolves
 * it — see docs/features/long-values.md.
 */
const MARK = '\uE000'
const REFERENCE = /\uE000[^\uE000]+:\d+:(\d+)\uE000$/

/** How much is asked for at a time, in bytes: an answer costs many times its size on its way over. */
const BATCH_BYTES = 8 * 1024 * 1024

/** Whether a cell holds the front of a value rather than the value. */
export function isShortened(value: Cell): value is string {
  return value !== null && value.endsWith(MARK) && REFERENCE.test(value)
}

const sizeOf = (value: string) => Number(REFERENCE.exec(value)?.[1] ?? 0)

export const longValues = {
  /** The whole of every shortened value among these, by the shortened one. Asks nothing for none. */
  load: async (values: Iterable<Cell>): Promise<Map<string, string>> => {
    const whole = new Map<string, string>()
    const read = async (batch: string[]) => {
      const answers = await call(() => api.LoadWholeValues(batch))
      batch.forEach((value, at) => whole.set(value, answers[at] ?? ''))
    }

    let batch: string[] = []
    let bytes = 0
    for (const value of new Set(values)) {
      if (!isShortened(value)) continue
      batch.push(value)
      bytes += sizeOf(value)
      if (bytes < BATCH_BYTES) continue

      await read(batch)
      batch = []
      bytes = 0
    }
    if (batch.length > 0) await read(batch)

    return whole
  },

  /** Lets go of what a read's rows were holding, once they have left the screen. */
  release: (runId: string): void => {
    if (runId !== '') void call(() => api.ReleaseValues(runId)).catch(() => undefined)
  },
}
