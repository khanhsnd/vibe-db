import type { Cell } from '@/bridge/tables'
import {
  compactJSON,
  fieldsOf,
  jsonProblem,
  layJSON,
  readJSON,
} from '@/features/results/jsonLayout'

/**
 * Whether a cell is written into the record **as the JSON it holds** rather than as a string — an
 * object or an array that parses, so a `json` column reads as a nested object with fold arrows
 * beside it instead of one long escaped line. Its text is spliced in **verbatim**, never through
 * `JSON.parse`, so a large number inside it is never rounded on its way to the screen.
 */
function embeds(cell: Cell): cell is string {
  if (cell === null) return false
  const start = cell.trimStart()
  return (start.startsWith('{') || start.startsWith('[')) && readJSON(cell) !== null
}

/**
 * The row as one JSON object keyed by column name. A cell that holds an object or an array is
 * written as that value; **every other cell is a string** or `null`, because every value crosses
 * the wire as text and a number shown as a number would be rounded past 2^53.
 */
export function spellRecord(names: readonly string[], row: readonly Cell[]): string {
  const fields = names.map((name, at) => {
    const cell = row[at] ?? null
    const value = cell === null ? 'null' : embeds(cell) ? cell : JSON.stringify(cell)
    return `${JSON.stringify(name)}:${value}`
  })
  return layJSON(`{${fields.join(',')}}`)
}

export type RecordReading =
  | { values: Array<Cell | undefined>; error?: undefined }
  | { values?: undefined; error: string }

/**
 * The JSON typed into the box, read back as one value per column — `undefined` for a column the
 * object leaves out, which is left as it is. Read off the grammar's tree rather than off
 * `JSON.parse`'s answer, so every token is kept as written: a string or `null` is the value itself,
 * a number or a boolean is its own spelling, and an object or an array is the JSON it is, with the
 * whitespace a layout put in taken out again. A key that names no column is an error rather than
 * something quietly thrown away.
 */
export function readRecord(names: readonly string[], text: string): RecordReading {
  const problem = jsonProblem(text)
  if (problem !== null) return { error: `Not valid JSON: ${problem}` }

  const top = readJSON(text)
  if (top === null || top.name !== 'Object') {
    return { error: 'A record is one JSON object, keyed by column name.' }
  }

  const values: Array<Cell | undefined> = names.map(() => undefined)
  for (const [key, value] of fieldsOf(top)) {
    const name = JSON.parse(text.slice(key.from, key.to)) as string
    const at = names.indexOf(name)
    if (at < 0) return { error: `No column is called "${name}".` }

    const spelled = text.slice(value.from, value.to)
    values[at] =
      value.name === 'Null'
        ? null
        : value.name === 'String'
          ? (JSON.parse(spelled) as string)
          : value.name === 'Object' || value.name === 'Array'
            ? compactJSON(spelled)
            : spelled
  }
  return { values }
}

/**
 * Whether what was read for a column is a change to the cell. Two JSON values differing only by
 * their whitespace are the same value, so opening a `json` cell laid out and typing into another
 * field stages nothing on it.
 */
export function changes(reading: Cell | undefined, cell: Cell): reading is Cell {
  if (reading === undefined || reading === cell) return false
  if (!embeds(reading) || !embeds(cell)) return true
  return compactJSON(reading) !== compactJSON(cell)
}
