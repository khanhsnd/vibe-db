import { copyText } from '@/bridge/clipboard'
import { longValues } from '@/bridge/values'

import { selectedBlocks, type GridData, type Selection } from './resultSet'

/**
 * Copies a selection, spelled by `spell`. A copy carries whole values and the grid holds only the
 * front of a long one, so those are read first — see `bridge/values`.
 */
export async function copyCells(
  selection: Selection,
  data: GridData,
  spell: (selection: Selection, data: GridData) => string,
): Promise<void> {
  const cells = selectedBlocks(selection, data).flatMap((block) => block.rows.flat())
  const whole = await longValues.load(cells)

  const read: GridData =
    whole.size === 0
      ? data
      : {
          ...data,
          rows: data.rows.map((row) =>
            row.map((cell) => (cell === null ? null : (whole.get(cell) ?? cell))),
          ),
        }
  await copyText(spell(selection, read))
}
