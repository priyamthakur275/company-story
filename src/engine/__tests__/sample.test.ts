import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildStory, chartSeries } from '..'
import { finding, kinds, sample, story, year } from './helpers'

const s = story(sample)
const lakh = 100_000

describe('the supplied file: figures', () => {
  // Worked out by hand from the raw file, in lakhs.
  const expected: Array<[string, number | null, number | null]> = [
    ['2016-17', 18.4, -3.1], ['2017-18', 96.4, 4.1], ['2018-19', 214.7, 18.2],
    ['2019-20', 198.3, -22.6], ['2020-21', null, null], ['2021-22', 412.9, 29.8],
    ['2022-23', 638, 54], ['2023-24', 891, 77], ['2024-25', 1124.6, 102.3],
  ]
  it.each(expected)('%s', (fy, revenue, profit) => {
    const money = year(s, fy).accounts?.shown
    expect(money?.revenueInr ?? null).toBe(revenue === null ? null : Math.round(revenue * lakh))
    expect(money?.profitInr ?? null).toBe(profit === null ? null : Math.round(profit * lakh))
  })

  it('lists every year in order, including the missing one', () => {
    expect(s.years.map((y) => y.fy)).toEqual(expected.map(([fy]) => fy))
    expect(s.counts).toEqual({ rowsInFile: 19, filingsUsed: 18, yearsWithAccounts: 8, yearsTotal: 9 })
  })
})

describe('the supplied file: problems', () => {
  it('finds exactly these, and nothing invented', () => {
    expect(kinds(s).sort()).toEqual([
      'date-format', 'duplicate', 'loan-dates-impossible', 'missing-accounts', 'missing-annual-returns',
      'mixed-units', 'out-of-order', 'revised', 'unit-mislabelled',
    ])
  })

  it('adjusts the 2023-24 unit but keeps the filed figure', () => {
    const y = year(s, '2023-24')
    expect(y.accounts).toMatchObject({ adjustedUnit: 'crores', reported: { unit: 'lakhs', revenue: 8.91, profit: 0.77 }, asFiled: { revenueInr: 891_000 } })
    expect(finding(s, 'unit-mislabelled')).toMatchObject({ severity: 'high', handling: 'adjusted', filingIds: ['S1239'] })
    expect(y.findingKeys).toContain(finding(s, 'unit-mislabelled')!.key)
  })

  it('switches every number and sentence together', () => {
    const filed = story(sample, 'as-filed')
    const at = (x: typeof s) => chartSeries(x.years).find((p) => p.fy === '2023-24')!
    expect(at(s).revenueInr).toBe(89_100_000)
    expect(at(filed).revenueInr).toBe(891_000)
    expect(year(s, '2024-25').headline).toBe('Revenue grows 26.2%')
    expect(year(filed, '2023-24').headline).toBe('Revenue falls 98.6%')
    expect(year(filed, '2024-25').headline).toBe('Revenue grows to 126 times the year before')
    expect(s.summary).toHaveLength(3)
    expect(s.summary.at(-1)).toContain('One figure is our reading: FY 2023-24 was filed as 8.91 lakhs, which we show as crores.')
    expect(filed.summary.at(-1)).toContain('shown here as filed, at 8.91 lakhs, so revenue seems to fall 98.6%')
  })

  it('reports the same problems in both views', () => {
    const filed = story(sample, 'as-filed')
    expect(filed.findings).toEqual(s.findings)
    expect(filed.adjustments).toEqual(s.adjustments)
  })

  it('gives the same answer whatever the date is', () => {
    expect(buildStory(sample, { today: '2040-01-01' })).toEqual(buildStory(sample, { today: '2026-01-01' }))
    expect(s.coverage).toEqual({ latestFiling: '2025-10-30', accountsTo: '2024-25' })
  })

  it('uses the revised accounts and remembers the first version', () => {
    expect(year(s, '2021-22').accounts).toMatchObject({
      filingId: 'S1171', superseded: [{ filingId: 'S1166', revenueInr: 40_290_000, profitInr: 3_150_000 }],
    })
    expect(year(s, '2021-22').detail).toContain('first filed revenue of ₹4.03 crore and a profit of ₹31.5 lakh, then replaced it on 15 December 2022')
    expect(year(s, '2021-22').sources.map((x) => [x.label, x.filingId])).toEqual([['Accounts', 'S1171'], ['Replaced accounts', 'S1166']])
  })

  it('counts the repeated filing once, even though its date is written two ways', () => {
    expect(finding(s, 'duplicate')).toMatchObject({ handling: 'merged', filingIds: ['S1081'] })
    expect(finding(s, 'id-reused')).toBeUndefined()
  })

  it('leaves both loan dates alone and calls the repayment date unreliable', () => {
    expect(s.loans).toEqual([expect.objectContaining({ registered: '2020-01-20', repaid: '2019-06-30', status: 'repaid-date-disputed' })])
    const f = finding(s, 'loan-dates-impossible')!
    expect(f.handling).toBe('left-as-filed')
    expect(year(s, '2019-20').findingKeys).toContain(f.key)
    expect(f.problem).toContain('204 days')
    expect(f.handled).toContain('A lead to verify on MCA')
    expect(f.handled).toContain('30 June 2023')
    expect(s.years.flatMap((y) => y.events).filter((e) => e.dateDisputed).map((e) => e.filingId)).toEqual(['S1190'])
  })

  it('never turns the two-year gap into one year of growth', () => {
    expect(year(s, '2020-21')).toMatchObject({ accounts: null, tone: 'missing', headline: 'No accounts on file' })
    expect(s.summary[1]).toContain('FY 2020-21 is a blind spot: no accounts or annual return on file, but forms filed that year show Arvind Rao leaving the board and Farah Khan joining it.')
    expect(year(s, '2021-22').revenueGrowth).toMatchObject({ status: 'across-gap', from: '2019-20', yearsApart: 2 })
  })
})

describe('the supplied file: story', () => {
  it('puts the board change in the year it was filed, which is the year with no accounts', () => {
    expect(year(s, '2020-21').events.map((e) => e.filingId).sort()).toEqual(['S1130', 'S1131'])
    expect(s.directors).toMatchObject([
      { name: 'Meera Joshi', left: null }, { name: 'Arvind Rao', left: '2020-12-02' }, { name: 'Farah Khan', joined: '2020-12-02', left: null },
    ])
  })

  it('measures growth from the first full year, not the nine-month one', () => {
    expect(year(s, '2016-17')).toMatchObject({ partYearMonths: 9, headline: 'A loss in its first nine months' })
    expect(s.growthSinceStart).toMatchObject({ from: '2017-18', to: '2024-25' })
    expect(s.growthSinceStart!.ratio).toBeCloseTo(11.67, 2)
    expect(year(s, '2017-18').revenueGrowth).toMatchObject({ status: 'ok', againstPartYear: true })
    expect(s.headline).toBe('Revenue grew from ₹96.4 lakh in FY 2017-18 to ₹11.25 crore in FY 2024-25')
  })
})

describe('no shortcuts', () => {
  it('has no company names, filing numbers or years from the sample in the engine', () => {
    const dir = new URL('../', import.meta.url)
    const code = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('\n')
    expect(code).not.toMatch(/tarangini|sample bank|meera|arvind|farah|8\.91|S1\d{3}\b/i)
  })

  it('finds the same problems when every name, number and year is changed', () => {
    const shifted = JSON.stringify(sample)
      .replaceAll('Tarangini Packaging', 'Other').replaceAll('Sample Bank', 'Another Bank')
      .replace(/"S(\d+)"/g, (_, n) => `"ZX-${Number(n) + 7000}"`)
      .replace(/"(20\d\d)-(\d\d)"/g, (_, a, b) => `"${a - 8}-${String((+b + 92) % 100).padStart(2, '0')}"`)
      .replace(/"(20\d\d)(-\d\d-\d\d)"/g, (_, y, rest) => `"${y - 8}${rest}"`)
      .replace(/\/(20\d\d)"/g, (_, y) => `/${y - 8}"`)
    expect(kinds(story(shifted)).sort()).toEqual(kinds(s).sort())
  })

  it('does not depend on the order of rows', () => {
    const { headline, summary, latest, loans } = story({ ...sample, filings: [...sample.filings].reverse() })
    expect({ headline, summary, latest, loans }).toEqual({ headline: s.headline, summary: s.summary, latest: s.latest, loans: s.loans })
  })
})
