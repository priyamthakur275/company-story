/** "A", "A and B", "A, B and C" */
export function list(items: string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/** Shortens a long list so one bad file cannot produce a page-long sentence. */
export function shortList(items: string[], max = 4): string {
  return items.length <= max ? list(items) : `${items.slice(0, max).join(', ')} and ${items.length - max} more`
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** Map.groupBy, written out because phones from before 2024 don't have it. */
export function groupBy<T, K>(items: Iterable<T>, keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

export const sameName = (a: string, b: string) =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()

export const fyLabel = (fy: string) => `FY ${fy}`

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
export const word = (n: number) => WORDS[n] ?? String(n)
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
