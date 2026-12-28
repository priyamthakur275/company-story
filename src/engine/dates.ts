export interface ParsedDate {
  iso: string | null
  format: 'iso' | 'other' | 'unreadable'
  /** Day and month could be swapped, e.g. 05/06/2019. Read the Indian way, day first. */
  ambiguous: boolean
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const UNREADABLE: ParsedDate = { iso: null, format: 'unreadable', ambiguous: false }

/** Builds an ISO date only if it is a real calendar day. new Date() would turn 31 February into 3 March. */
function realDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  const ok = y >= 1000 && date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return ok ? date.toISOString().slice(0, 10) : null
}

export function parseDate(value: unknown): ParsedDate {
  if (typeof value !== 'string') return UNREADABLE
  const text = value.trim()

  let match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(text)
  if (match) {
    const iso = realDate(+match[1]!, +match[2]!, +match[3]!)
    return iso ? { iso, format: 'iso', ambiguous: false } : UNREADABLE
  }

  match = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(text)
  if (match) return other(realDate(+match[1]!, +match[2]!, +match[3]!))

  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
  if (match) {
    const [a, b, y] = [+match[1]!, +match[2]!, +match[3]!]
    const dayFirst = realDate(y, b, a)
    if (dayFirst) return other(dayFirst, a <= 12 && b <= 12 && a !== b)
    return other(realDate(y, a, b)) // 10/29/2019 can only be month first
  }

  match = /^(\d{1,2})[\s-]([a-z]{3,9})[\s,-]+(\d{4})$/i.exec(text)
  if (match) {
    const month = MONTHS.indexOf(match[2]!.slice(0, 3).toLowerCase()) + 1
    return month ? other(realDate(+match[3]!, month, +match[1]!)) : UNREADABLE
  }
  return UNREADABLE
}

function other(iso: string | null, ambiguous = false): ParsedDate {
  return iso ? { iso, format: 'other', ambiguous } : UNREADABLE
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
}

/** 20 January 2020 */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`
}

/** January 2020 */
export function monthYear(iso: string): string {
  const [y, m] = iso.split('-').map(Number) as [number, number]
  return `${MONTH_NAMES[m - 1]} ${y}`
}

/* Indian financial years run 1 April to 31 March and are written 2016-17. */

export function fyFromStart(startYear: number): string {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`
}

export const fyStart = (fy: string) => Number(fy.slice(0, 4))
export const fyEndDate = (fy: string) => `${fyStart(fy) + 1}-03-31`

export function fyOfDate(iso: string): string {
  const [y, m] = iso.split('-').map(Number) as [number, number]
  return fyFromStart(m >= 4 ? y : y - 1)
}

/** Accepts 2016-17, 2016-2017, FY 2016-17 and 2016/17. Rejects 2016-18, which is not one year. */
export function parseFy(value: unknown, earliest: number, latest: number): string | null {
  if (typeof value !== 'string') return null
  const match = /^(?:FY\s*)?(\d{4})\s*[-/–]\s*(\d{2}|\d{4})$/i.exec(value.trim())
  if (!match) return null
  const start = Number(match[1])
  const end = match[2]!
  const matches = end.length === 4 ? Number(end) === start + 1 : Number(end) === (start + 1) % 100
  return matches && start >= earliest && start <= latest ? fyFromStart(start) : null
}

export function fyRange(first: string, last: string): string[] {
  const out: string[] = []
  for (let y = fyStart(first); y <= fyStart(last); y++) out.push(fyFromStart(y))
  return out
}
