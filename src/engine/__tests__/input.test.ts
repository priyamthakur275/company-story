import { describe, expect, it } from 'vitest'
import { buildStory } from '..'
import { parseDate, parseFy } from '../dates'
import { formatInr, readNumber } from '../money'
import { company, finding, kinds, sample, story, TODAY, year } from './helpers'

const run = (input: unknown) => buildStory(input, { today: TODAY })

describe('empty and broken files', () => {
  it.each([
    ['empty text', ''], ['spaces', '  \n '], ['null', null], ['undefined', undefined], ['{}', '{}'], ['empty list', '[]'],
    ['no filings', '{"company":"A","filings":[]}'],
  ])('%s is empty, not an error', (_, input) => expect(run(input).status).toBe('empty'))

  it.each([
    ['a number', '42', 'wrong-shape'], ['text', '"hello"', 'wrong-shape'], ['no filings key', '{"company":"A"}', 'wrong-shape'],
    ['filings not a list', '{"filings":"S1"}', 'wrong-shape'], ['no usable rows', '{"filings":[1,null,"x",{}]}', 'nothing-usable'],
    ['too large', `"${'x'.repeat(5_000_001)}"`, 'too-large'],
  ])('%s is a clear error', (_, input, code) => expect(run(input)).toMatchObject({ status: 'error', problem: { code } }))

  it('points at the line that breaks the JSON', () => {
    const broken = JSON.stringify(sample, null, 1).replace('"form": "Accounts",', '"form": "Accounts"')
    const line = broken.slice(0, broken.indexOf('"form": "Accounts"\n')).split('\n').length
    const result = run(broken)
    expect(result).toMatchObject({ status: 'error', problem: { code: 'not-json' } })
    expect(Math.abs((result as { problem: { line: number } }).problem.line - line)).toBeLessThanOrEqual(1)
  })
  it('shows the lines around the fault', () => {
    const result = run('{\n "company": "A"\n "filings": []\n}')
    expect(result).toMatchObject({ problem: { line: 3, excerpt: [{ line: 1 }, { line: 2 }, { line: 3, text: ' "filings": []', fault: true }, { line: 4 }] } })
  })
  it('explains a file cut off halfway', () => {
    const result = run(JSON.stringify(sample, null, 1).slice(0, 900))
    expect(result).toMatchObject({ status: 'error', problem: { code: 'not-json', line: expect.any(Number) } })
  })
  it('accepts a bare list and a byte order mark', () => {
    expect(story(sample.filings).company).toBe('Unnamed company')
    expect(story(`\uFEFF${JSON.stringify(sample)}`).company).toBe(sample.company)
  })
})

describe('broken rows in a good file', () => {
  it('skips what it cannot read and says so', () => {
    const s = story({ ...sample, filings: [null, 7, ...sample.filings, { id: 'Z1' }] })
    expect(finding(s, 'row-skipped')!.title).toBe('3 rows could not be read')
    expect(s.latest!.revenueInr).toBe(112_460_000)
  })
  it('leaves bad figures blank instead of using zero', () => {
    const s = story(company([[500, 40, 'lakhs'], [510, 41, 'dollars'], [520, 42, 'lakhs']], [
      { id: 'B1', form: 'Accounts', filed: '2014-10-01', financial_year: '2013-14', unit: 'lakhs', revenue: 'NaN', profit: 5 },
      { id: 'B2', form: 'Accounts', filed: '2015-10-01', financial_year: '2014-15', unit: 'lakhs', revenue: -80, profit: 5 },
    ]))
    for (const fy of ['2011-12', '2013-14', '2014-15']) expect(year(s, fy).accounts!.shown.revenueInr).toBeNull()
    expect(finding(s, 'figure-unreadable')!.years).toEqual(['2011-12', '2013-14', '2014-15'])
  })
  it('keeps a form it does not know and shows it by name', () => {
    const s = story(company([[500, 40, 'lakhs']], [{ id: 'N1', form: 'Auditor resigned', filed: '2010-06-01' }]))
    expect(kinds(s)).toContain('form-unknown')
    expect(year(s, '2010-11').events).toMatchObject([{ text: 'Auditor resigned', type: 'other' }])
  })
  it('does not trust names that exist on every object', () => {
    expect(kinds(story(company([[5, 1, 'lakhs']], [{ id: 'N1', form: 'constructor', filed: '2010-06-01' }])))).toContain('form-unknown')
  })
  it('flags dates that cannot be right without moving them or stretching the timeline', () => {
    const s = story(company([[500, 40, 'lakhs'], [520, 42, 'lakhs']], [
      { id: 'I1', form: 'Incorporation', filed: '2010-04-10', directors: ['A', 'B'], capital_inr: 100000 },
      { id: 'E1', form: 'Share allotment', filed: '1988-01-01', shares: 10, raised_inr: 1000 },
      { id: 'E2', form: 'Share allotment', filed: '2099-01-01', shares: 10, raised_inr: 1000 },
      { id: 'E3', form: 'Share allotment', filed: '31/02/2011', shares: 10, raised_inr: 1000 },
    ]))
    expect(s.years.map((y) => y.fy)).toEqual(['2010-11', '2011-12'])
    expect(s.undated.map((e) => e.filingId).sort()).toEqual(['E1', 'E2', 'E3'])
    expect(finding(s, 'date-impossible')!.filingIds.sort()).toEqual(['E1', 'E2'])
    expect(finding(s, 'date-unreadable')!.filingIds).toEqual(['E3'])
  })
  it('treats an unknown unit as unreadable, including names built into JavaScript', () => {
    for (const unit of ['dollars', '__proto__', 'constructor', 5, null]) {
      const s = story(company([[500, 40, unit as string]]))
      expect(year(s, '2010-11').accounts!.shown.revenueInr).toBeNull()
      expect(kinds(s)).toContain('figure-unreadable')
    }
  })
  it('separates a reused number from a true repeat', () => {
    const row = { id: 'R1', form: 'Share allotment', filed: '2011-01-01', shares: 10, raised_inr: 1000 }
    const s = story(company([[5, 1, 'lakhs']], [row, { ...row }, { ...row, shares: 99 }]))
    expect(s.capital).toHaveLength(2)
    expect(kinds(s)).toEqual(expect.arrayContaining(['duplicate', 'id-reused']))
  })
})

describe('other companies', () => {
  const loan = (id: string, form: string, filed: string, amount = 100) => ({ id, form, filed, lender: 'Bank', amount_inr: amount })
  it('matches each repayment to a loan that already existed', () => {
    const s = story(company([[5, 1, 'lakhs']], [
      loan('A1', 'Loan registered', '2011-01-01'), loan('A2', 'Loan registered', '2013-01-01'), loan('A3', 'Loan repaid', '2012-01-01'),
    ]))
    expect(s.loans.map((l) => [l.registeredId, l.repaidId, l.status])).toEqual([['A1', 'A3', 'repaid'], ['A2', null, 'open']])
    expect(kinds(s)).not.toContain('loan-dates-impossible')
  })
  it('pairs a later repayment with the loan before it, not with one taken after it', () => {
    const s = story(company([[5, 1, 'lakhs']], [
      { ...loan('B1', 'Loan registered', '2013-01-01') }, { ...loan('B2', 'Loan repaid', '2012-01-01') }, { ...loan('B3', 'Loan repaid', '2014-01-01') },
    ]))
    expect(s.loans.map((l) => [l.registeredId, l.repaidId, l.status])).toEqual([['B1', 'B3', 'repaid'], [null, 'B2', 'repaid-unmatched']])
  })
  it('prefers accounts marked revised over a later copy that is not', () => {
    const row = { form: 'Accounts', financial_year: '2010-11', unit: 'lakhs', profit: 1 }
    const s = story({ company: 'A', filings: [
      { ...row, id: 'V1', filed: '2011-10-01', revenue: 50 }, { ...row, id: 'V2', filed: '2011-11-01', revenue: 60, note: 'Revised' }, { ...row, id: 'V3', filed: '2011-12-01', revenue: 50 },
    ] })
    expect(year(s, '2010-11').accounts!.filingId).toBe('V2')
    const unmarked = story({ company: 'A', filings: [{ ...row, id: 'V3', filed: '2011-12-01', revenue: 70 }, { ...row, id: 'V1', filed: '2011-10-01', revenue: 50 }] })
    expect(year(unmarked, '2010-11').accounts!.filingId).toBe('V3')
    expect(finding(unmarked, 'revised')!.problem).toContain('none is marked as revised')
  })
  it('reports a repayment with no loan', () => {
    expect(kinds(story(company([[5, 1, 'lakhs']], [loan('A1', 'Loan repaid', '2011-01-01')])))).toContain('loan-unmatched')
  })
  it('does not call the first year missing for a company formed in January to March', () => {
    const born = (filed: string) => ({ id: 'I', form: 'Incorporation', filed, directors: ['A', 'B'] })
    expect(kinds(story(company([[5, 1, 'lakhs']], [born('2010-02-01')])))).not.toContain('missing-accounts')
    expect(finding(story(company([[5, 1, 'lakhs']], [born('2009-06-01')])), 'missing-accounts')!.years).toEqual(['2009-10'])
  })
  it('notices a board with too few directors', () => {
    const s = story(company([[5, 1, 'lakhs']], [
      { id: 'I', form: 'Incorporation', filed: '2010-04-01', directors: ['A', 'B'] },
      { id: 'D', form: 'Director left', filed: '2010-09-01', name: 'b' },
    ]))
    expect(finding(s, 'director-mismatch')!.title).toBe('Only 1 current director on file')
  })
  it('tells a story with no accounts at all', () => {
    const s = story({ company: 'New', filings: [{ id: 'I', form: 'Incorporation', filed: '2026-05-01', directors: ['A', 'B'], capital_inr: 100000 }] })
    expect(s.headline).toBe('No readable revenue figures on file')
    expect(s.summary).toEqual(['The company was incorporated in May 2026 with two directors and ₹1 lakh of capital.'])
  })
})

describe('small parts', () => {
  it.each([
    ['2019-10-29', '2019-10-29', 'iso'], ['29/10/2019', '2019-10-29', 'other'], ['29-10-2019', '2019-10-29', 'other'],
    ['10/29/2019', '2019-10-29', 'other'], ['29 Oct 2019', '2019-10-29', 'other'], ['5/6/2019', '2019-06-05', 'other'],
    ['2019-02-30', null, 'unreadable'], ['31/02/2019', null, 'unreadable'], ['soon', null, 'unreadable'],
  ])('date %s', (raw, iso, format) => expect(parseDate(raw)).toMatchObject({ iso, format }))
  it('knows when day and month could be swapped', () => {
    expect(parseDate('05/06/2019').ambiguous).toBe(true)
    expect(parseDate('29/10/2019').ambiguous).toBe(false)
    expect(parseDate('06/06/2019').ambiguous).toBe(false)
  })
  it.each([['2016-17', '2016-17'], ['FY 2016-2017', '2016-17'], ['1999-00', '1999-00'], ['2016-18', null], ['2925-26', null], ['', null]])(
    'financial year %s', (raw, fy) => expect(parseFy(raw, 1900, 2027)).toBe(fy))
  it.each([['2,14,700', 214700], ['₹ 96.4', 96.4], ['(22.6)', -22.6], ['−5', -5], ['12abc', null], ['', null], [Infinity, null], [NaN, null], [1e308, null], ['9'.repeat(30), null], [true, null]])(
    'number %s', (raw, n) => expect(readNumber(raw)).toBe(n))
  it.each([[112_460_000, '₹11.25 crore'], [-2_260_000, '−₹22.6 lakh'], [85_000, '₹85,000'], [0, '₹0'], [12_345_600_000, '₹1,234.56 crore']])(
    'money %d', (n, text) => expect(formatInr(n)).toBe(text))
})
