/**
 * Two cells of a numeric column, compared as the numbers they spell.
 *
 * A cell arrives as the server's own text, and a `BIGINT` or a `NUMERIC(38,10)` can hold more digits
 * than a JavaScript number keeps — `9007199254740993` reads back as `…992` — so a plain decimal is
 * compared **digit by digit** and only a spelling with an exponent goes through `Number`. Answers
 * `null` where either side is not a number at all, for the caller to compare as text: two `NaN`s
 * would otherwise have compared equal, and a sort with an inconsistent comparator is no order.
 */
export function compareNumbers(left: string, right: string): number | null {
  const a = DECIMAL.exec(left)
  const b = DECIMAL.exec(right)
  if (a !== null && b !== null) return compareDecimals(a, b)

  if (left.trim() === '' || right.trim() === '') return null
  const x = Number(left)
  const y = Number(right)
  if (Number.isNaN(x) || Number.isNaN(y)) return null
  return x === y ? 0 : x < y ? -1 : 1
}

const DECIMAL = /^\s*([+-]?)(\d*)(?:\.(\d*))?\s*$/

function compareDecimals(a: RegExpExecArray, b: RegExpExecArray): number | null {
  const left = parts(a)
  const right = parts(b)
  if (left === null || right === null) return null

  if (left.negative !== right.negative) return left.negative ? -1 : 1
  const magnitude = compareMagnitude(left, right)
  return left.negative ? -magnitude : magnitude
}

interface Decimal {
  negative: boolean
  whole: string
  fraction: string
}

function parts(match: RegExpExecArray): Decimal | null {
  const [, sign, rawWhole = '', rawFraction = ''] = match
  if (rawWhole === '' && rawFraction === '') return null

  const whole = rawWhole.replace(/^0+/, '')
  const fraction = rawFraction.replace(/0+$/, '')
  // Zero has no sign: `-0` and `0.00` are the same number as `0`.
  const zero = whole === '' && fraction === ''
  return { negative: sign === '-' && !zero, whole, fraction }
}

function compareMagnitude(left: Decimal, right: Decimal): number {
  if (left.whole.length !== right.whole.length) return left.whole.length < right.whole.length ? -1 : 1
  if (left.whole !== right.whole) return left.whole < right.whole ? -1 : 1

  const width = Math.max(left.fraction.length, right.fraction.length)
  const a = left.fraction.padEnd(width, '0')
  const b = right.fraction.padEnd(width, '0')
  return a === b ? 0 : a < b ? -1 : 1
}
