import { byDate } from './checks'
import { daysBetween, fyEndDate, fyOfDate, fyRange, fyStart, longDate, monthYear } from './dates'
import { formatCount, formatInr, formatPct, formatReported, number } from './money'
import { RULES } from './rules'
import { capital, fyLabel, list, plural, shortList, word } from './text'
import type {
  Adjustment, CapitalRecord, CompanyStory, DirectorRecord, Filing, FiguresView, Finding, Growth, LoanRecord, ShareholderPoint, TimelineEvent, YearAccounts, YearStory,
} from './types'

/** Step 6. Turns checked data into sentences. Everything here is worked out from the data; nothing is written for one company. */

export interface StoryInput {
  company: string
  filings: Filing[]
  accounts: Map<string, YearAccounts>
  directors: DirectorRecord[]
  loans: LoanRecord[]
  findings: Finding[]
  /** Rows whose date a check has called unreliable. */
  disputed: Set<number>
  incorporated: string | null
  view: FiguresView
  adjustments: Adjustment[]
}

type Told = Pick<CompanyStory, 'firstFy' | 'lastFy' | 'headline' | 'summary' | 'latest' | 'growthSinceStart' | 'coverage' | 'years' | 'undated' | 'capital' | 'shareholders'>

export function tellStory(input: StoryInput): Told {
  const events = [...byDate(input.filings), ...input.filings.filter((f) => !f.filed)].filter((f) => f.form !== 'accounts' && f.form !== 'annual-return').map((f) => toEvent(f, input.disputed))
    // Within a year, a date we don't trust goes last so it can't look like part of the sequence.
    .sort((a, b) => Number(a.dateDisputed) - Number(b.dateDisputed))
  const shareholders = shareholderPoints(input.filings)
  const years = buildYears(input, events, shareholders)
  const withRevenue = years.filter((y) => y.accounts?.shown.revenueInr != null)
  const last = withRevenue.at(-1) ?? null
  const start = withRevenue.find((y) => !y.partYearMonths) ?? null
  const from = start?.accounts?.shown.revenueInr
  const capitalRows = capitalRecords(input.filings, input.disputed)
  return {
    firstFy: years[0]?.fy ?? null,
    lastFy: years.at(-1)?.fy ?? null,
    years,
    undated: events.filter((e) => !e.fy),
    capital: capitalRows,
    shareholders,
    latest: last && { fy: last.fy, ...last.accounts!.shown, marginPct: last.marginPct },
    growthSinceStart: start && last && from && start !== last ? { from: start.fy, to: last.fy, ratio: last.accounts!.shown.revenueInr! / from } : null,
    coverage: {
      latestFiling: input.filings.filter((f) => f.filed && !input.disputed.has(f.row)).map((f) => f.filed!).sort().at(-1) ?? null,
      accountsTo: [...input.accounts.keys()].sort().at(-1) ?? null,
    },
    headline: companyHeadline(withRevenue),
    summary: companySummary(input, years, capitalRows),
  }
}

/* ---------- Years ---------- */

function buildYears(input: StoryInput, events: TimelineEvent[], shareholders: ShareholderPoint[]): YearStory[] {
  const { accounts, incorporated, findings } = input
  const known = [
    ...accounts.keys(),
    ...shareholders.map((s) => s.fy),
    ...events.filter((e) => e.fy && !e.dateDisputed).map((e) => e.fy!),
  ].sort()
  if (known.length === 0) return []

  const range = fyRange(known[0]!, known.at(-1)!)
  // An unreliable date must not stretch the timeline, but its event still needs a home.
  for (const e of events) if (e.fy && !range.includes(e.fy)) e.fy = null

  const firstFy = incorporated && fyOfDate(incorporated)
  const months = incorporated && firstFy ? Math.max(1, Math.round(daysBetween(incorporated, fyEndDate(firstFy)) / 30.44)) : 12
  const years: YearStory[] = []
  for (const fy of range) {
    const a = accounts.get(fy) ?? null
    const previous = years.findLast((y) => y.accounts?.shown.revenueInr != null) ?? null
    const year: YearStory = {
      fy,
      accounts: a,
      partYearMonths: fy === firstFy && months < 12 ? months : null,
      marginPct: a ? marginOf(a.shown) : null,
      revenueGrowth: growth(previous, fy, a?.shown.revenueInr ?? null),
      shareholders: shareholders.find((s) => s.fy === fy)?.count ?? null,
      sources: [
        ...(a ? [{ label: 'Accounts' as const, filingId: a.filingId, filed: a.filed }] : []),
        ...(a?.superseded ?? []).map((s) => ({ label: 'Replaced accounts' as const, filingId: s.filingId, filed: s.filed })),
        ...shareholders.filter((s) => s.fy === fy).map((s) => ({ label: 'Annual return' as const, filingId: s.filingId, filed: s.filed })),
      ],
      events: events.filter((e) => e.fy === fy),
      tone: !a ? 'missing' : a.shown.profitInr === null ? 'neutral' : a.shown.profitInr < 0 ? 'loss' : a.shown.profitInr > 0 ? 'profit' : 'neutral',
      headline: '',
      detail: '',
      findingKeys: findings
        .filter((f) => f.severity !== 'low' && (f.years.includes(fy) || events.some((e) => e.fy === fy && f.filingIds.includes(e.filingId))))
        .map((f) => f.key),
    }
    year.headline = yearHeadline(year, years)
    year.detail = yearDetail(year, input.filings)
    years.push(year)
  }
  return years
}

export function marginOf(money: { revenueInr: number | null; profitInr: number | null }): number | null {
  return money.revenueInr && money.profitInr !== null ? (money.profitInr / money.revenueInr) * 100 : null
}

/** Growth is only called growth when the two years are next to each other. */
function growth(previous: YearStory | null, fy: string, revenue: number | null): Growth {
  const base = previous?.accounts?.shown.revenueInr
  if (!previous || !base || revenue === null) return { status: 'none' }
  const ratio = revenue / base
  const change = { pct: (ratio - 1) * 100, ratio, from: previous.fy }
  const yearsApart = fyStart(fy) - fyStart(previous.fy)
  return yearsApart === 1 ? { status: 'ok', ...change, againstPartYear: previous.partYearMonths !== null } : { status: 'across-gap', ...change, yearsApart }
}

function yearHeadline(year: YearStory, earlier: YearStory[]): string {
  if (!year.accounts) return 'No accounts on file'
  const { revenueInr, profitInr } = year.accounts.shown
  if (revenueInr === null && profitInr === null) return 'Accounts filed, but the figures can’t be read'

  const past = earlier.filter((y) => y.accounts?.shown.profitInr != null)
  const before = past.at(-1)
  const loss = profitInr !== null && profitInr < 0
  const profit = profitInr !== null && profitInr > 0
  const change = revenuePhrase(year.revenueGrowth)

  if (past.length === 0) {
    const when = year.partYearMonths ? `its first ${year.partYearMonths === 1 ? 'month' : `${word(year.partYearMonths)} months`}` : 'the first year on file'
    return loss ? `A loss in ${when}` : profit ? `A profit in ${when}` : `Accounts for ${when}`
  }
  if (year.revenueGrowth.status === 'across-gap') {
    const { ratio, yearsApart } = year.revenueGrowth
    const state = loss ? 'a loss' : profit ? 'a profit' : 'no profit or loss'
    const size = ratio >= 1.9 && ratio <= 2.1 ? `revenue about twice the level of ${word(yearsApart)} years earlier` : ratio >= 1.05 ? `revenue ${times(ratio)} the level of ${word(yearsApart)} years earlier` : ratio <= 0.95 ? `revenue below the level of ${word(yearsApart)} years earlier` : `revenue close to the level of ${word(yearsApart)} years earlier`
    // Accounts only "resume" after a year with none. A year we couldn't read is not a year without accounts.
    return earlier.at(-1)?.accounts ? `${capital(state)}, and ${size}` : `Accounts resume with ${state}, and ${size}`
  }
  const turn =
    profit && !past.some((y) => y.tone === 'profit') ? 'First profit'
    : profit && before?.tone === 'loss' ? 'Back in profit'
    : loss && before?.tone !== 'loss' ? 'Slips into a loss'
    : loss ? 'Another loss'
    : null
  if (year.revenueGrowth.status === 'ok' && year.revenueGrowth.againstPartYear) return `${turn ?? 'Revenue rises'}, in its first full year`
  if (turn && change) return `${turn} as revenue ${change}`
  if (turn) return turn
  return change ? `Revenue ${change}` : profit ? 'A profitable year' : 'Accounts filed'
}

/** Compares unrounded, so 2.96 times is never described as "triples". */
function revenuePhrase(g: Growth): string | null {
  if (g.status !== 'ok') return null
  if (g.ratio >= 4) return `grows to ${times(g.ratio)} the year before`
  if (g.ratio >= 3) return 'more than triples'
  if (g.ratio >= 2) return 'more than doubles'
  if (Math.abs(g.pct) < RULES.steadyPct) return 'holds steady'
  return `${g.pct > 0 ? 'grows' : 'falls'} ${formatPct(g.pct)}`
}

export const times = (ratio: number) =>
  `${number(ratio, ratio >= 100 ? 0 : 1)} times`

function yearDetail(year: YearStory, filings: Filing[]): string {
  const a = year.accounts
  if (!a) return `There are no accounts${hasReturn(filings, year.fy) ? '' : ' or annual return'} for this year in the file, so revenue and profit are unknown. We leave it blank instead of estimating.`
  const { revenueInr, profitInr } = a.shown
  const parts: string[] = []
  const profitText = profitInr === null ? null : profitInr < 0 ? `a loss of ${formatInr(-profitInr)}` : profitInr > 0 ? `a profit of ${formatInr(profitInr)}` : 'neither profit nor loss'
  if (revenueInr !== null) parts.push(`Revenue was ${formatInr(revenueInr)}${profitText ? `, with ${profitText}` : '. Profit is not readable'}.`)
  else if (profitText) parts.push(`${capital(profitText)}. Revenue is not readable.`)
  if (year.partYearMonths) parts.push(`This covers only about ${plural(year.partYearMonths, 'month')}, because the company was new.`)
  if (a.adjustedUnit && a.reported.revenue !== null && a.reported.unit) {
    parts.push(`The form says ${formatReported(a.reported.revenue, a.reported.unit)}. We read it as ${a.adjustedUnit}.`)
  }
  if (a.superseded.length) parts.push(replacedText(a))
  return parts.join(' ')
}

/** What the earlier version said, so a revision reads as an event and not just a flag. */
function replacedText(a: YearAccounts): string {
  const first = a.superseded.at(-1)!
  const was = [
    first.revenueInr !== null && first.revenueInr !== a.asFiled.revenueInr ? `revenue of ${formatInr(first.revenueInr)}` : '',
    first.profitInr !== null && first.profitInr !== a.asFiled.profitInr ? `${first.profitInr < 0 ? `a loss of ${formatInr(-first.profitInr)}` : `a profit of ${formatInr(first.profitInr)}`}` : '',
  ].filter(Boolean)
  const when = a.filed ? ` on ${longDate(a.filed)}` : ''
  return was.length ? `The company first filed ${list(was)}, then replaced it${when}.` : `The company filed these accounts again${when}, with the same figures.`
}

const hasReturn = (filings: Filing[], fy: string) => filings.some((f) => f.form === 'annual-return' && f.fy === fy)

/** "Arvind Rao leaving the board and Farah Khan joining it", or null if the board did not change. */
function boardChange(year: YearStory, filings: Filing[]): string | null {
  const names = (form: Filing['form']) =>
    filings.filter((f) => f.form === form && f.person && year.events.some((e) => e.filingId === f.id)).map((f) => f.person!)
  const left = names('director-left')
  const joined = names('director-joined')
  const parts = [left.length ? `${shortList(left, 2)} leaving the board` : '', joined.length ? `${shortList(joined, 2)} joining${left.length ? ' it' : ' the board'}` : ''].filter(Boolean)
  return parts.length ? list(parts) : null
}

/* ---------- Events, money and owners ---------- */

function toEvent(f: Filing, disputed: Set<number>): TimelineEvent {
  const amount = f.amountInr === null ? null : formatInr(f.amountInr)
  const who = f.person ?? 'A director'
  const lender = f.lender ?? 'an unnamed lender'
  const text: Record<Filing['form'], string> = {
    incorporation: `Incorporated${amount ? ` with ${amount} of capital` : ''}${f.directors.length ? `. First directors: ${shortList(f.directors)}` : ''}`,
    'share-allotment': `Issued ${f.shares === null ? 'new' : formatCount(f.shares)} shares${amount ? ` and raised ${amount}` : ''}`,
    'loan-registered': `${amount ? `${amount} loan` : 'Loan'} from ${lender} registered`,
    'loan-repaid': `${amount ? `${amount} loan` : 'Loan'} from ${lender} marked repaid`,
    'director-joined': `${who} joined the board`,
    'director-left': `${who} left the board`,
    accounts: f.formLabel,
    'annual-return': f.formLabel,
    other: f.formLabel,
  }
  return { filingId: f.id, type: f.form, date: f.filed, fy: f.filed && fyOfDate(f.filed), text: text[f.form], dateDisputed: disputed.has(f.row) }
}

function shareholderPoints(filings: Filing[]): ShareholderPoint[] {
  const latest = new Map<string, Filing>()
  for (const f of filings) {
    if (f.form !== 'annual-return' || !f.fy || f.shareholders === null) continue
    const held = latest.get(f.fy)
    if (!held || (f.filed ?? '') >= (held.filed ?? '')) latest.set(f.fy, f)
  }
  return [...latest].sort(([a], [b]) => fyStart(a) - fyStart(b)).map(([fy, f]) => ({ filingId: f.id, filed: f.filed, fy, count: f.shareholders! }))
}

function capitalRecords(filings: Filing[], disputed: Set<number>): CapitalRecord[] {
  return filings
    .filter((f) => (f.form === 'incorporation' || f.form === 'share-allotment') && (f.amountInr !== null || f.shares !== null))
    .map((f) => ({
      filingId: f.id, date: f.filed, dateDisputed: disputed.has(f.row), label: f.form === 'incorporation' ? 'Starting capital' as const : 'Shares issued' as const,
      amountInr: f.amountInr, shares: f.shares,
      pricePerShareInr: f.form === 'share-allotment' && f.shares && f.amountInr !== null ? f.amountInr / f.shares : null,
    }))
}

/* ---------- The one-minute version ---------- */

/** Starts from the first full year when there is one: a part year makes growth look bigger than it was. */
function companyHeadline(years: YearStory[]): string {
  const last = years.at(-1)
  if (!last) return 'No readable revenue figures on file'
  const full = years.filter((y) => !y.partYearMonths)
  const start = full[0] ?? years[0]!
  const now = last.accounts!.shown.revenueInr!
  if (start === last) return `Revenue of ${formatInr(now)} in ${fyLabel(last.fy)}`
  const then = start.accounts!.shown.revenueInr!
  const verb = now > then * 1.05 ? 'grew' : now < then * 0.95 ? 'fell' : 'held steady,'
  return `Revenue ${verb} from ${formatInr(then)} in ${fyLabel(start.fy)} to ${formatInr(now)} in ${fyLabel(last.fy)}`
}

/** Up to three short paragraphs: how it began, what happened, and where it stands. */
function companySummary(input: StoryInput, years: YearStory[], capitalRows: CapitalRecord[]): string[] {
  const beginning: string[] = []
  const middle: string[] = []
  const now: string[] = []
  const born = input.filings.find((f) => f.form === 'incorporation')
  if (born) {
    const capitalText = born.amountInr === null ? '' : `${formatInr(born.amountInr)} of capital`
    const directors = born.directors.length ? `${word(born.directors.length)} director${born.directors.length === 1 ? '' : 's'}` : ''
    const withText = [directors, capitalText].filter(Boolean)
    beginning.push(`The company was incorporated${input.incorporated ? ` in ${monthYear(input.incorporated)}` : ''}${withText.length ? ` with ${list(withText)}` : ''}.`)
  }

  const rated = years.filter((y) => y.accounts?.shown.profitInr != null)
  const losses = rated.filter((y) => y.tone === 'loss')
  const profits = rated.filter((y) => y.tone === 'profit')
  if (rated.length > 1) {
    if (losses.length === 0) middle.push(`It has not reported a loss in any of the ${rated.length} years on file.`)
    else if (profits.length === 0) middle.push(`It has not reported a profit in any of the ${rated.length} years on file.`)
    else middle.push(`It made a profit in ${profits.length} of the ${rated.length} years on file. ${losses.length === 1 ? 'The loss was' : 'The losses were'} in ${shortList(losses.map((y) => fyLabel(y.fy)))}.`)
  }

  const raised = capitalRows.filter((c) => c.label === 'Shares issued' && c.amountInr)
  const loans = input.loans.filter((l) => l.registeredId && l.amountInr)
  const loanDate = loans.length === 1 && !input.filings.some((f) => f.id === loans[0]!.registeredId && input.disputed.has(f.row)) ? loans[0]!.registered : null
  const funding = [
    raised.length ? `raised ${formatInr(sum(raised.map((c) => c.amountInr!)))} from new shares${raised.length === 1 && raised[0]!.date && !raised[0]!.dateDisputed ? ` in ${monthYear(raised[0]!.date)}` : ''}` : '',
    loans.length ? `registered ${loans.length === 1 ? `a ${formatInr(loans[0]!.amountInr!)} loan` : `${loans.length} loans totalling ${formatInr(sum(loans.map((l) => l.amountInr!)))}`}${loanDate ? ` in ${monthYear(loanDate)}` : ''}` : '',
  ].filter(Boolean)
  if (funding.length) beginning.push(`To fund itself, it ${list(funding)}.`)

  // The hardest year is the biggest loss after the first set of accounts, since most companies start with one.
  const hardest = losses.filter((y) => y !== rated[0]).sort((a, b) => a.accounts!.shown.profitInr! - b.accounts!.shown.profitInr!)[0]
  if (hardest) {
    const drop = hardest.revenueGrowth.status === 'ok' && hardest.revenueGrowth.pct < 0 ? `revenue fell ${formatPct(hardest.revenueGrowth.pct)} and ` : ''
    middle.push(`Its hardest year was ${fyLabel(hardest.fy)}, when ${drop}it lost ${formatInr(-hardest.accounts!.shown.profitInr!)}.`)
  }

  const gaps = years.filter((y) => y.tone === 'missing' && y.fy < (rated.at(-1)?.fy ?? ''))
  for (const gap of gaps.slice(0, 2)) {
    const change = boardChange(gap, input.filings)
    middle.push(`${fyLabel(gap.fy)} is a blind spot: no accounts${hasReturn(input.filings, gap.fy) ? '' : ' or annual return'} on file${change ? `, but forms filed that year show ${change}` : ''}.`)
  }
  if (gaps.length > 2) middle.push(`${plural(gaps.length - 2, 'more year')} on this timeline ${gaps.length === 3 ? 'has' : 'have'} no accounts.`)

  const latest = rated.at(-1)
  if (latest) {
    const { revenueInr, profitInr } = latest.accounts!.shown
    const result = profitInr! < 0 ? `a loss of ${formatInr(-profitInr!)}` : `a profit of ${formatInr(profitInr!)}`
    const keeps = latest.marginPct !== null && latest.marginPct > 0 ? ` It kept about ₹${formatCount(Math.round(latest.marginPct))} of every ₹100 it earned.` : ''
    now.push(`In ${fyLabel(latest.fy)}, the latest year on file, it reported ${revenueInr === null ? '' : `revenue of ${formatInr(revenueInr)} and `}${result}.${keeps}`)
  }

  for (const a of input.adjustments.slice(0, 2)) {
    const year = years.find((y) => y.fy === a.fy)!
    const swing = year.revenueGrowth.status === 'none' ? '' : `, so revenue seems to ${year.revenueGrowth.pct < 0 ? 'fall' : 'jump'} ${year.revenueGrowth.pct < 0 ? formatPct(year.revenueGrowth.pct) : `to ${times(year.revenueGrowth.ratio)} the earlier level`}`
    now.push(input.view === 'adjusted'
      ? `One figure is our reading: ${fyLabel(a.fy)} was filed as ${formatReported(a.revenue, a.from)}, which we show as ${a.to}.`
      : `${fyLabel(a.fy)} is shown here as filed, at ${formatReported(a.revenue, a.from)}${swing}. That is probably a unit mistake.`)
  }
  return [beginning, middle, now].filter((p) => p.length).map((p) => p.join(' '))
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
