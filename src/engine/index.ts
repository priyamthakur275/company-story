import { resolveAccounts } from './accounts'
import { byDate, checkCoverage, checkDates, checkFigures, checkOrder, matchLoans, numberOutliers, traceDirectors } from './checks'
import { removeDuplicates } from './duplicates'
import { parseInput } from './parse'
import { marginOf, tellStory } from './story'
import type { EngineResult, FiguresView, Finding, Money, Severity, YearStory } from './types'
import { checkUnits } from './units'

export * from './types'
export { formatInr, formatPct, formatReported, INR_PER_UNIT } from './money'
export { longDate, monthYear } from './dates'
export { times } from './story'

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 }

/**
 * The whole engine: anything in, a story or a clear explanation out. It does not throw on bad input.
 * `today` is only used to spot filing dates in the future.
 * `view` picks the figures, and every number and sentence follows from that one choice.
 */
export function buildStory(input: unknown, options: { today?: string; view?: FiguresView } = {}): EngineResult {
  const today = options.today ?? new Date().toISOString().slice(0, 10)

  const parsed = parseInput(input, today)
  if (!parsed.ok) return parsed.result
  const { company, note, rowsInFile } = parsed.input

  const unique = removeDuplicates(parsed.input.filings)
  const { filings } = unique
  const resolved = resolveAccounts(filings)
  const units = checkUnits(resolved.accounts)
  const view = options.view ?? 'adjusted'
  const accounts = view === 'adjusted' ? units.accounts : resolved.accounts

  const incorporated = byDate(filings.filter((f) => f.form === 'incorporation'))[0]?.filed ?? null
  const outliers = numberOutliers(filings)
  const loans = matchLoans(filings, outliers)
  const dates = checkDates(filings, incorporated, today)
  const board = traceDirectors(filings)

  const findings: Finding[] = [
    ...units.findings,
    ...loans.findings,
    ...checkCoverage(filings, accounts, incorporated),
    ...resolved.findings,
    ...unique.findings,
    ...dates.findings,
    ...checkFigures(accounts),
    ...board.findings,
    ...parsed.input.findings,
    ...checkOrder(parsed.input.filings, outliers),
  ].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])

  const told = tellStory({
    company, filings, accounts, findings, incorporated, view, adjustments: units.adjustments,
    directors: board.directors, loans: loans.loans, disputed: new Set([...loans.disputed, ...dates.disputed]),
  })

  return {
    status: 'ok',
    story: {
      company, sourceNote: note, incorporated, view, adjustments: units.adjustments, ...told,
      directors: board.directors, loans: loans.loans, findings,
      counts: {
        rowsInFile, filingsUsed: filings.length,
        yearsWithAccounts: accounts.size, yearsTotal: told.years.length,
      },
    },
  }
}

/** Chart rows. A year with no accounts stays in the list with nulls, so the chart shows a gap. */
export function chartSeries(years: YearStory[]): Array<Money & { fy: string; marginPct: number | null }> {
  return years.map((y) => {
    const money = y.accounts?.shown ?? { revenueInr: null, profitInr: null }
    return { fy: y.fy, ...money, marginPct: marginOf(money) }
  })
}
