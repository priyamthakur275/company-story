import { describe, expect, it } from 'vitest'
import { buildStory } from '..'
import { findJsonFault } from '../json'
import { sample, story, TODAY } from './helpers'

/** Repeatable random numbers, so a failure can be reproduced. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

describe('very long input', () => {
  const name = 'A Very Long Company Name '.repeat(20)
  const filings = Array.from({ length: 40 }, (_, i) => {
    const y = 1985 + i
    const fy = `${y}-${String((y + 1) % 100).padStart(2, '0')}`
    return [
      { id: `L${y}1`, form: 'Accounts', filed: `${y + 1}-10-20`, financial_year: fy, unit: 'lakhs', revenue: 100 + i * 40, profit: 5 + i * 3 },
      { id: `L${y}2`, form: 'Annual return', filed: `${y + 1}-11-20`, financial_year: fy, shareholders: 2 + i },
      ...Array.from({ length: 48 }, (_, k) => ({ id: `L${y}${k + 10}`, form: 'Loan registered', filed: `${y}-0${4 + (k % 5)}-15`, lender: `${name}${k}`, amount_inr: 100000 + k })),
    ]
  }).flat()

  it('handles 40 years and 2,000 filings quickly', () => {
    const start = performance.now()
    const s = story({ company: name, filings })
    expect(performance.now() - start).toBeLessThan(1500)
    expect(s.years).toHaveLength(40)
    expect(s.counts.filingsUsed).toBe(2000)
    expect(Math.max(...s.summary.map((line) => line.length))).toBeLessThan(700)
  })
})

describe('damaged input', () => {
  it('never throws, whatever is changed', () => {
    const next = random(7)
    const junk = [null, undefined, '', 'x', -1, 0, 1e308, NaN, [], {}, true, '31/31/2020', '2016-18', '__proto__', '9'.repeat(400), '2099-01-01']
    for (let i = 0; i < 3000; i++) {
      const copy = structuredClone(sample) as unknown as { filings: Array<Record<string, unknown>> }
      for (let n = 0; n < 1 + next() * 8; n++) {
        const row = copy.filings[Math.floor(next() * copy.filings.length)]!
        const keys = Object.keys(row)
        const key = keys[Math.floor(next() * keys.length)]
        if (key) row[key] = junk[Math.floor(next() * junk.length)]
        if (next() < 0.1) copy.filings.splice(Math.floor(next() * copy.filings.length), 1)
      }
      const result = buildStory(copy, { today: TODAY })
      const text = JSON.stringify(result.status === 'ok' ? { ...result.story, findings: result.story.findings.map(({ evidence: _, ...f }) => f) } : result)
      expect(text).not.toMatch(/undefined|\bNaN\b|Infinity|\[object/)
      if (result.status === 'ok') {
        expect(new Set(result.story.findings.map((f) => f.key)).size).toBe(result.story.findings.length)
        for (const y of result.story.years) for (const v of Object.values(y.accounts?.shown ?? {})) expect(v === null || Number.isFinite(v)).toBe(true)
      }
    }
  })
  it('finds the same broken line as JSON.parse, in 2,000 damaged files', () => {
    const next = random(3)
    const good = JSON.stringify(sample, null, 1)
    expect(findJsonFault(good)).toBeNull()
    let compared = 0
    for (let i = 0; i < 2000; i++) {
      const at = Math.floor(next() * good.length)
      const bad = good.slice(0, at) + ['', ',', '"', '}', 'x', '\n', '\\'][Math.floor(next() * 7)] + good.slice(at + 1)
      let message: string | null = null
      try { JSON.parse(bad) } catch (e) { message = (e as Error).message }
      const fault = findJsonFault(bad)
      expect(fault === null).toBe(message === null)
      const position = /position (\d+)/.exec(message ?? '')
      if (!position || fault === null) continue
      const line = (p: number) => bad.slice(0, p).split('\n').length
      expect(line(fault)).toBe(line(Number(position[1])))
      compared++
    }
    expect(compared).toBeGreaterThan(1000)
  })
  it('does not change the object it is given', () => {
    const before = JSON.stringify(sample)
    buildStory(sample, { today: TODAY })
    expect(JSON.stringify(sample)).toBe(before)
  })
})
