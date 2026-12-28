/**
 * Finds where a broken JSON file goes wrong.
 * JSON.parse knows, but browsers report it differently and Safari gives no position at all, so we look ourselves.
 * Returns the position of the first character that doesn't belong, or null if the text is valid.
 */
export function findJsonFault(source: string): number | null {
  const space = /[ \t\n\r]*/y
  const string = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y
  const simple = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y
  const open: Array<'{' | '['> = []
  let at = 0
  let want: 'value' | 'value or end' | 'key' | 'key or end' | 'colon' | 'comma or end' = 'value'

  const take = (pattern: RegExp) => {
    pattern.lastIndex = at
    const match = pattern.exec(source)
    if (match) at = pattern.lastIndex
    return match !== null
  }

  for (;;) {
    take(space)
    const char = source[at]
    if (want === 'comma or end' && open.length === 0) return at < source.length ? at : null
    if (char === undefined) return source.trimEnd().length

    const inside = open.at(-1)
    if (want.endsWith('or end') && char === (inside === '{' ? '}' : ']')) {
      open.pop()
      at++
      want = 'comma or end'
    } else if (want === 'comma or end') {
      if (char !== ',') return at
      at++
      want = inside === '{' ? 'key' : 'value'
    } else if (want === 'colon') {
      if (char !== ':') return at
      at++
      want = 'value'
    } else if (want === 'key' || want === 'key or end') {
      if (!take(string)) return at
      want = 'colon'
    } else if (char === '{' || char === '[') {
      open.push(char)
      at++
      want = char === '{' ? 'key or end' : 'value or end'
    } else {
      if (!take(string) && !take(simple)) return at
      want = 'comma or end'
    }
  }
}
