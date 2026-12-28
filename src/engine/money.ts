import { RULES } from './rules'
import type { Unit } from './types'

export const INR_PER_UNIT: Record<Unit, number> = { rupees: 1, lakhs: 1e5, crores: 1e7 }
export const UNITS: Unit[] = ['rupees', 'lakhs', 'crores']

const UNIT_NAMES: Record<string, Unit> = {
  rupee: 'rupees', rupees: 'rupees', rs: 'rupees', inr: 'rupees', '₹': 'rupees',
  lakh: 'lakhs', lakhs: 'lakhs', lac: 'lakhs', lacs: 'lakhs',
  crore: 'crores', crores: 'crores', cr: 'crores',
}

export function readUnit(value: unknown): Unit | null {
  if (typeof value !== 'string') return null
  const name = value.trim().toLowerCase().replace(/\.$/, '')
  return Object.hasOwn(UNIT_NAMES, name) ? UNIT_NAMES[name]! : null // a plain lookup would accept "constructor"
}

/** Rounded to the rupee, because 214.7 * 100000 is 21469999.999999996 in floating point. */
export function toInr(value: number | null, unit: Unit | null): number | null {
  return value === null || unit === null ? null : Math.round(value * INR_PER_UNIT[unit])
}

/** Reads 214.7, "2,14,700", "₹ 96.4" and "(22.6)". Anything less clear returns null instead of a guess. */
export function readNumber(value: unknown): number | null {
  if (typeof value === 'number') return inRange(value)
  if (typeof value !== 'string') return null
  let text = value.trim().replace(/^(₹|rs\.?|inr)\s*/i, '')
  let sign = 1
  const bracketed = /^\((.+)\)$/.exec(text)
  if (bracketed) {
    text = bracketed[1]!
    sign = -1
  }
  if (!/^[-−]?\d[\d,]*(\.\d+)?$/.test(text)) return null
  return inRange(sign * Number(text.replace('−', '-').replaceAll(',', '')))
}

const inRange = (n: number) => (Math.abs(n) <= RULES.maxFigure ? n : null) // NaN fails this test too

export type MoneyScale = 'auto' | 'lakhs' | 'crores'

/** Building a formatter is slow, so each kind is built once. */
const formatters = new Map<number, Intl.NumberFormat>()
export function number(value: number, digits = 2): string {
  let f = formatters.get(digits)
  if (!f) formatters.set(digits, (f = new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits })))
  return f.format(value)
}

/** ₹11.25 crore, −₹22.6 lakh, ₹85,000 */
export function formatInr(inr: number, scale: MoneyScale = 'auto'): string {
  const size = Math.abs(inr)
  const sign = inr < 0 ? '−' : ''
  if (scale === 'crores' || (scale === 'auto' && size >= 1e7)) return `${sign}₹${number(size / 1e7)} crore`
  if (scale === 'lakhs' || (scale === 'auto' && size >= 1e5)) return `${sign}₹${number(size / 1e5)} lakh`
  return `${sign}₹${number(size, 0)}`
}

/** The figure exactly as the form gives it: "8.91 lakhs", "18,40,000 rupees". */
export function formatReported(value: number, unit: Unit): string {
  return `${value < 0 ? '−' : ''}${number(Math.abs(value), 6)} ${unit}`
}

export const formatPct = (pct: number) => `${number(Math.abs(pct), 1)}%`
export const formatCount = (n: number) => number(n, 0)
