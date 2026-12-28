import { describe, expect, it } from 'vitest'
import { buildStory } from '..'
import { SAMPLES } from '../../samples'
import { finding, kinds, story, TODAY, year } from './helpers'

const text = async (name: string) => SAMPLES.find((s) => s.name === name)!.text()

describe('test files offered on the page', () => {
  it.each(['Empty file', 'No filings yet'])('%s is empty', async (name) => {
    expect(buildStory(await text(name), { today: TODAY }).status).toBe('empty')
  })

  it('damaged rows: the readable part still tells a story, and every fault is listed', async () => {
    const s = story(await text('Damaged rows'))
    expect(s.latest).toMatchObject({ fy: '2023-24', revenueInr: 13_100_000 })
    expect(kinds(s)).toEqual(expect.arrayContaining([
      'row-skipped', 'year-unreadable', 'figure-unreadable', 'date-impossible', 'date-unreadable', 'date-format', 'loan-unmatched', 'director-mismatch', 'form-unknown', 'row-incomplete',
    ]))
    expect(finding(s, 'row-skipped')!.problem).toBe('Rows 12, 14 and 15 do not say which forms they are.')
  })
  it('damaged rows: a date we call impossible is never repeated as fact', async () => {
    const s = story(await text('Damaged rows'))
    expect(s.summary.join(' ')).not.toContain('2099')
    expect(s.capital.at(-1)).toMatchObject({ date: '2099-01-01', dateDisputed: true })
  })
  it('damaged rows: unreadable accounts are not described as missing accounts', async () => {
    const s = story(await text('Damaged rows'))
    expect(year(s, '2019-20').headline).toBe('Accounts filed, but the figures can’t be read')
    expect(year(s, '2020-21').headline).toBe('A profit, and revenue 1.7 times the level of three years earlier')
    expect(year(s, '2023-24').headline).toMatch(/^Accounts resume/)
  })

  it('very long: only the problems planted in it are found', async () => {
    const s = story(await text('Very long'))
    expect(s.years).toHaveLength(40)
    expect(kinds(s).sort()).toEqual(['missing-accounts', 'missing-annual-returns', 'unit-mislabelled'])
    expect(s.adjustments.map((a) => a.fy)).toEqual(['2004-05'])
  })
})
