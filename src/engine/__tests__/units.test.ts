import { describe, expect, it } from 'vitest'
import { company, finding, kinds, story, year } from './helpers'

const L = 'lakhs'
const C = 'crores'
const adjusted = (s: ReturnType<typeof story>) => s.years.filter((y) => y.accounts?.adjustedUnit).map((y) => [y.fy, y.accounts!.adjustedUnit])

describe('wrong unit labels: adjusted', () => {
  it('crores labelled as lakhs', () => {
    expect(adjusted(story(company([[500, 40, L], [6, 0.5, L], [720, 60, L]])))).toEqual([['2011-12', 'crores']])
  })
  it('lakhs labelled as crores', () => {
    expect(adjusted(story(company([[500, 40, L], [600, 50, C], [720, 60, L]])))).toEqual([['2011-12', 'lakhs']])
  })
  it('rupees labelled as lakhs', () => {
    expect(adjusted(story(company([[50, 4, L], [6_000_000, 500_000, L], [72, 6, L]])))).toEqual([['2011-12', 'rupees']])
  })
  it('two wrong years in a row', () => {
    const s = story(company([[400, 30, L], [500, 40, L], [6, 0.5, L], [7, 0.6, L], [800, 65, L], [900, 75, L]]))
    expect(adjusted(s)).toEqual([['2012-13', 'crores'], ['2013-14', 'crores']])
    expect(s.findings.filter((f) => f.kind === 'unit-mislabelled')).toHaveLength(1)
  })
  it('two separate wrong years', () => {
    const s = story(company([[400, 30, L], [5, 0.4, L], [600, 50, L], [700, 60, L], [8, 0.7, L], [900, 75, L]]))
    expect(adjusted(s)).toEqual([['2011-12', 'crores'], ['2014-15', 'crores']])
  })
  it('a wrong year next to a gap', () => {
    expect(adjusted(story(company([[500, 40, L], null, [6, 0.5, L], [720, 60, L]])))).toEqual([['2012-13', 'crores']])
  })
})

describe('wrong unit labels: flagged but left alone', () => {
  it.each([
    ['first year', [[5, 0.4, L], [600, 50, L], [720, 60, L]], '2010-11'],
    ['last year', [[500, 40, L], [600, 50, L], [7.2, 0.6, L]], '2012-13'],
  ] as const)('%s, which has a neighbour on one side only', (_, rows, fy) => {
    const s = story(company(rows.map((r) => [...r])))
    expect(adjusted(s)).toEqual([])
    expect(finding(s, 'unit-suspect')).toMatchObject({ handling: 'left-as-filed', years: [fy] })
  })
  it('no profit figure to test against', () => {
    const s = story(company([[500, 40, L], [6, null, L], [720, 60, L]]))
    expect(adjusted(s)).toEqual([])
    expect(kinds(s)).toContain('unit-suspect')
  })
  it('a real collapse and recovery, where margin did not survive', () => {
    const s = story(company([[500, 40, L], [6, -30, L], [720, 60, L]]))
    expect(adjusted(s)).toEqual([])
    expect(finding(s, 'unit-suspect')!.handled).toContain('may be real')
  })
  it('as many odd years as normal ones', () => {
    const s = story(company([[500, 40, L], [6, 0.5, L], [7, 0.6, L], [800, 65, L]]))
    expect(adjusted(s)).toEqual([])
    expect(kinds(s)).toContain('unit-suspect')
  })
})

describe('genuine changes: not flagged', () => {
  it.each([
    ['fast growth', [[10, -5, L], [90, 3, L], [800, 60, L]]],
    ['a steep fall that stays down', [[900, 60, L], [80, -50, L], [60, -10, L]]],
    ['a tiny loss-making first year', [[2, -30, L], [90, 5, L], [200, 20, L]]],
    ['a sharp 15-times dip and recovery', [[0.75, 0.06, C], [5, 0.4, L], [0.8, 0.07, C]]],
    ['a year with no revenue', [[500, 40, L], [0, -5, L], [520, 41, L]]],
    ['different units used correctly', [[5_000_000, 400_000, 'rupees'], [60, 5, L], [0.72, 0.06, C]]],
  ] as const)('%s', (_, rows) => {
    const s = story(company(rows.map((r) => [...r])))
    expect(kinds(s)).not.toContain('unit-mislabelled')
    expect(kinds(s)).not.toContain('unit-suspect')
  })
  it('handles one year on its own', () => {
    expect(year(story(company([[500, 40, L]])), '2010-11').headline).toBe('A profit in the first year on file')
  })
})
