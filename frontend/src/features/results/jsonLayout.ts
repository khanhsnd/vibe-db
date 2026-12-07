import { LANGUAGES } from './notation'

/** The one node type this needs, taken off the parser so nothing imports the tree package. */
type Node = ReturnType<(typeof LANGUAGES)['json']['parser']['parse']>['topNode']

const INDENT = '  '

/**
 * A JSON value laid out two spaces to a level, **every token kept exactly as it was written**.
 *
 * It is not `JSON.stringify(JSON.parse(…))`, and that is the point: a round trip through the platform
 * turns every number into a double, so a `bigint` id inside a `jsonb` document — `12345678901234567890`
 * — comes back as `12345678901234567000`, and a reader who then changed one other character in the
 * laid-out view would write the rounded number back without ever having seen it change. Here a
 * number, a string and its escapes are sliced off the text verbatim and only the whitespace between
 * them is this function's.
 *
 * The structure is `@codemirror/lang-json`'s tree — the grammar `DocumentView` colours the same text
 * with — so nothing here scans anything. A value that does not parse comes back untouched, the
 * layout being a convenience and never the value.
 */
export function layJSON(text: string): string {
  const tree = LANGUAGES.json.parser.parse(text)

  let broken = false
  tree.iterate({
    enter: (node) => {
      if (node.type.isError) broken = true
      return !broken
    },
  })

  const value = tree.topNode.firstChild
  if (broken || value === null) return text

  return laid(value, text, '')
}

function laid(node: Node, text: string, indent: string): string {
  const inner = indent + INDENT

  if (node.name === 'Object') {
    const fields = named(node).map((property) => {
      const [name, value] = named(property)
      if (name === undefined || value === undefined) {
        return inner + text.slice(property.from, property.to)
      }
      return `${inner}${text.slice(name.from, name.to)}: ${laid(value, text, inner)}`
    })
    return fields.length === 0 ? '{}' : `{\n${fields.join(',\n')}\n${indent}}`
  }

  if (node.name === 'Array') {
    const items = named(node).map((item) => inner + laid(item, text, inner))
    return items.length === 0 ? '[]' : `[\n${items.join(',\n')}\n${indent}]`
  }

  return text.slice(node.from, node.to)
}

/** A node's children that are values or properties, without the punctuation between them. */
function named(node: Node): Node[] {
  const out: Node[] = []
  for (let child = node.firstChild; child !== null; child = child.nextSibling) {
    if (/^\w/.test(child.name)) out.push(child)
  }
  return out
}
