import { buildStory, type CompanyStory, type FiguresView, type FindingKind } from '..'
import sample from '../../../public/data/filings.json'

export const TODAY = '2026-12-28'
export { sample }

export function story(input: unknown, view?: FiguresView): CompanyStory {
  const result = buildStory(input, { today: TODAY, view })
  if (result.status !== 'ok') throw new Error(`Expected a story, got ${result.status}: ${result.problem.title}`)
  return result.story
}

export const kinds = (s: CompanyStory): FindingKind[] => s.findings.map((f) => f.kind)
export const finding = (s: CompanyStory, kind: FindingKind) => s.findings.find((f) => f.kind === kind)
export const year = (s: CompanyStory, fy: string) => s.years.find((y) => y.fy === fy)!

type Row = Record<string, unknown>
let nextId = 1

/** Accounts for consecutive years from 2010-11, each `[revenue, profit, unit]`. Null means nothing was filed. */
export function company(rows: Array<[number, number | null, string] | null>, extra: Row[] = []) {
  const filings = rows.flatMap((row, i) => {
    const y = 2010 + i
    return row
      ? [{ id: `X${nextId++}`, form: 'Accounts', filed: `${y + 1}-10-20`, financial_year: `${y}-${String((y + 1) % 100).padStart(2, '0')}`, unit: row[2], revenue: row[0], profit: row[1] }]
      : []
  })
  return { company: 'Example Private Limited', filings: [...filings, ...extra] }
}
