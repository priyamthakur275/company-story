import { daysBetween, fyEndDate, fyFromStart, fyOfDate, fyRange, fyStart, longDate, monthYear } from './dates'
import { formatInr } from './money'
import { yearsText } from './parse'
import { RULES } from './rules'
import { fyLabel, groupBy, list, plural, sameName, shortList } from './text'
import type { DirectorRecord, Filing, Finding, LoanRecord, YearAccounts } from './types'

/** Step 5. Checks that look across filings. None of them changes a filed value. */

/** Dated filings in date order. For equal dates, a joining comes before a leaving, then file order. */
export function byDate(filings: Filing[]): Filing[] {
  const rank = (f: Filing) => (f.form === 'incorporation' ? 0 : f.form === 'director-left' ? 2 : 1)
  return filings
    .filter((f) => f.filed)
    .sort((a, b) => a.filed!.localeCompare(b.filed!) || rank(a) - rank(b) || a.row - b.row)
}

/* ---------- Years with nothing filed ---------- */

export function checkCoverage(filings: Filing[], accounts: Map<string, YearAccounts>, incorporated: string | null): Finding[] {
  const findings: Finding[] = []
  const filed = [...accounts.keys()].sort()
  const first = filed[0]
  const last = filed.at(-1)
  if (!first || !last) return findings

  const from = incorporated && fyOfDate(incorporated) < first ? firstAccountsDue(incorporated) : first
  const missing = fyRange(from < first ? from : first, last).filter((fy) => !accounts.has(fy))
  if (missing.length) {
    const other = filings.filter((f) => f.filed && f.form !== 'accounts' && f.form !== 'annual-return' && missing.includes(fyOfDate(f.filed)))
    findings.push({
      key: 'missing-accounts', kind: 'missing-accounts', severity: 'high', handling: 'left-blank',
      title: `No accounts on file for ${yearsText(missing)}`,
      problem: `The file goes straight past ${missing.length === 1 ? 'this year' : 'these years'}, so revenue and profit are unknown.`,
      handled: 'We left a gap in the chart. We don’t draw a line across it, estimate it, or call the next change one year’s growth.',
      filingIds: [], years: missing,
      evidence: other.slice(0, 4).map((f) => ({ label: 'Still filed in this period', value: `${f.id}, ${f.formLabel}${f.person ? ` (${f.person})` : ''}` })),
    })
  }

  const withReturn = filings.filter((f) => f.form === 'annual-return' && f.fy).sort((a, b) => fyStart(a.fy!) - fyStart(b.fy!))
  const returns = [...new Set(withReturn.map((f) => f.fy!))]
  const jumps = withReturn.flatMap((f, i) => {
    const before = withReturn[i - 1]
    const hidden = before && f.shareholders !== null && before.shareholders !== null && f.shareholders !== before.shareholders && fyStart(f.fy!) - fyStart(before.fy!) > 1
    return hidden ? [{ label: 'Change with no date', value: `${before.shareholders} shareholders in ${before.fy}, ${f.shareholders} in ${f.fy}` }] : []
  })
  const span = fyRange(first, last)
  const without = span.filter((fy) => !returns.includes(fy))
  if (without.length) {
    findings.push({
      key: 'missing-annual-returns', kind: 'missing-annual-returns', severity: 'low', handling: 'left-blank',
      title: `Annual returns are on file for ${span.length - without.length} of ${span.length} years`,
      problem: `There is none for ${yearsText(without)}.`,
      handled: 'We show the shareholder count only for years that have a return, and don’t guess when it changed.',
      filingIds: [], years: without, evidence: jumps.slice(0, 4),
    })
  }

  return findings
}

/** A company formed on or after 1 January closes its first year the following March (Companies Act 2013, s.2(41)). */
function firstAccountsDue(incorporated: string): string {
  const start = fyStart(fyOfDate(incorporated))
  return fyFromStart(Number(incorporated.slice(5, 7)) <= 3 ? start + 1 : start)
}

/* ---------- Filing order ---------- */

/** Splits "S1190" into a series and a number so filings can be compared by the order they were numbered. */
function filingNumber(id: string): { series: string; n: number } | null {
  const match = /^(.*?)(\d{1,15})$/.exec(id)
  return match ? { series: match[1]!, n: Number(match[2]) } : null
}

export interface OrderOutlier {
  filing: Filing
  /** Dates of the nearest filings by number that are in sequence. */
  after: string | null
  before: string | null
}

/** Filings whose number and date disagree: the fewest you would have to remove to put the rest in order. */
export function numberOutliers(filings: Filing[]): OrderOutlier[] {
  const numbered = filings.flatMap((filing) => {
    const number = filing.filed && filingNumber(filing.id)
    return number ? [{ filing, ...number }] : []
  })
  return [...groupBy(numbered, (x) => x.series).values()].flatMap((group) => {
    const ordered = group.sort((a, b) => a.n - b.n || a.filing.filed!.localeCompare(b.filing.filed!)).map((x) => x.filing)
    const keep = longestInOrder(ordered.map((f) => f.filed!))
    return ordered.flatMap((filing, i) => {
      if (keep.has(i)) return []
      const near = (step: number) => {
        for (let j = i + step; j >= 0 && j < ordered.length; j += step) if (keep.has(j)) return ordered[j]!.filed
        return null
      }
      return [{ filing, after: near(-1), before: near(1) }]
    })
  })
}

/** Indexes of a longest non-decreasing subsequence, in n log n so a long file stays fast. */
function longestInOrder(values: string[]): Set<number> {
  const tails: number[] = []
  const previous: number[] = []
  values.forEach((value, i) => {
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (values[tails[mid]!]! <= value) lo = mid + 1
      else hi = mid
    }
    previous[i] = lo ? tails[lo - 1]! : -1
    tails[lo] = i
  })
  const keep = new Set<number>()
  for (let i = tails.at(-1) ?? -1; i >= 0; i = previous[i]!) keep.add(i)
  return keep
}

export function checkOrder(filings: Filing[], outliers: OrderOutlier[]): Finding[] {
  const dated = filings.filter((f) => f.filed)
  const early = dated.filter((f, i) => i > 0 && f.filed! < dated[i - 1]!.filed!)
  if (early.length === 0 && outliers.length === 0) return []
  const involved = outliers.length ? outliers.map((o) => o.filing) : early
  return [{
    key: 'out-of-order', kind: 'out-of-order', severity: 'low', handling: 'sorted',
    title: 'Filings are not listed in date order',
    problem: outliers.length
      ? `The file mostly follows filing numbers, but the dates on ${shortList(involved.map((f) => f.id))} don’t follow the same sequence.`
      : `${plural(early.length, 'filing')} ${early.length === 1 ? 'is' : 'are'} listed after a later one.`,
    handled: 'We sorted everything by filing date before telling the story.',
    filingIds: [...new Set(involved.map((f) => f.id))], years: [],
    evidence: involved.slice(0, 6).map((f) => ({ label: f.id, value: longDate(f.filed!) })),
  }]
}

/* ---------- Loans ---------- */

export function matchLoans(filings: Filing[], outliers: OrderOutlier[]): { loans: LoanRecord[]; findings: Finding[]; disputed: Set<number> } {
  const open = filings.filter((f) => f.form === 'loan-registered').sort(earliest)
  const repayments = filings.filter((f) => f.form === 'loan-repaid').sort(earliest)
  const same = (a: Filing, b: Filing) => sameName(a.lender ?? '', b.lender ?? '') && a.amountInr === b.amountInr
  const pairs = new Map<Filing, Filing>()
  const used = new Set<Filing>()

  // First pair each repayment with a loan that already existed. Only then accept an impossible order.
  const passes: Array<(loan: Filing, paid: Filing) => boolean> = [
    (loan, paid) => !loan.filed || !paid.filed || loan.filed <= paid.filed,
    () => true,
  ]
  for (const allowed of passes) {
    for (const paid of repayments) {
      if (used.has(paid)) continue
      const loan = open.find((l) => !pairs.has(l) && same(l, paid) && allowed(l, paid))
      if (!loan) continue
      pairs.set(loan, paid)
      used.add(paid)
    }
  }

  const findings: Finding[] = []
  const disputed = new Set<number>()
  const loans: LoanRecord[] = open.map((loan) => {
    const paid = pairs.get(loan) ?? null
    const impossible = Boolean(paid?.filed && loan.filed && paid.filed < loan.filed)
    if (paid && impossible) {
      disputed.add(paid.row)
      findings.push(impossibleLoan(loan, paid, outliers))
    }
    return {
      lender: loan.lender ?? 'Lender not named', amountInr: loan.amountInr,
      registeredId: loan.id, registered: loan.filed, repaidId: paid?.id ?? null, repaid: paid?.filed ?? null,
      status: !paid ? 'open' : impossible ? 'repaid-date-disputed' : 'repaid',
    }
  })

  for (const paid of repayments.filter((p) => !used.has(p))) {
    loans.push({
      lender: paid.lender ?? 'Lender not named', amountInr: paid.amountInr,
      registeredId: null, registered: null, repaidId: paid.id, repaid: paid.filed, status: 'repaid-unmatched',
    })
    findings.push({
      key: `loan-unmatched:${paid.id}`, kind: 'loan-unmatched', severity: 'medium', handling: 'left-as-filed',
      title: `${paid.id} repays a loan we can’t find`,
      problem: `No registered loan in the file matches this lender and amount${paid.amountInr === null ? '' : ` (${formatInr(paid.amountInr)})`}.`,
      handled: 'We list the repayment on its own and don’t assume which loan it closes.',
      filingIds: [paid.id], years: [], evidence: [],
    })
  }
  return { loans, findings, disputed }
}

const earliest = (a: Filing, b: Filing) => (a.filed ?? '9999').localeCompare(b.filed ?? '9999') || a.row - b.row

function impossibleLoan(loan: Filing, paid: Filing, outliers: OrderOutlier[]): Finding {
  const days = daysBetween(paid.filed!, loan.filed!)
  const amount = loan.amountInr === null ? '' : `${formatInr(loan.amountInr)} `
  const outlier = outliers.find((o) => o.filing.row === paid.row)
  const evidence = [
    { label: `Registered (${loan.id})`, value: longDate(loan.filed!) },
    { label: `Repaid (${paid.id})`, value: longDate(paid.filed!) },
  ]
  let hint = 'We can’t tell which of the two dates is wrong.'
  if (outlier?.after && outlier.before && outlier.after <= outlier.before) {
    evidence.push({ label: 'Its filing number falls between', value: `${longDate(outlier.after)} and ${longDate(outlier.before)}` })
    const match = sameDayWithin(paid.filed!, outlier.after, outlier.before)
    hint = `A lead to verify on MCA: by filing number, ${paid.id} belongs between ${monthYear(outlier.after)} and ${monthYear(outlier.before)}${match ? `, and ${longDate(match)} has the same day and month` : ''}. Check the original satisfaction-of-charge form for a wrong year.`
  }
  return {
    key: `loan-dates-impossible:${loan.id}`, kind: 'loan-dates-impossible', severity: 'high', handling: 'left-as-filed',
    title: 'A loan is marked repaid before it was taken',
    problem: `The ${amount}loan from ${loan.lender ?? 'an unnamed lender'} is marked repaid ${plural(days, 'day')} before it was registered.`,
    handled: `We kept both dates as filed and marked the repayment date as unreliable. ${hint}`,
    filingIds: [loan.id, paid.id], years: [], evidence,
  }
}

/** The one date in a window with the same day and month, or null if there is none or more than one. */
function sameDayWithin(iso: string, from: string, to: string): string | null {
  const hits: string[] = []
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    const candidate = `${y}${iso.slice(4)}`
    if (candidate >= from && candidate <= to && candidate !== iso) hits.push(candidate)
  }
  return hits.length === 1 ? hits[0]! : null
}

/* ---------- Dates that can't be right ---------- */

export function checkDates(filings: Filing[], incorporated: string | null, today: string): { findings: Finding[]; disputed: Set<number> } {
  const bad: Array<{ filing: Filing; why: string }> = []
  const reason = ([why, items]: [string, typeof bad]) => `${shortList(items.map((b) => b.filing.id))} ${items.length === 1 ? 'is dated' : 'are dated'} ${why}`
  for (const filing of filings) {
    if (!filing.filed) continue
    if (filing.filed > today) bad.push({ filing, why: 'in the future' })
    else if (incorporated && filing.filed < incorporated) bad.push({ filing, why: 'before the company existed' })
    else if (filing.form === 'accounts' && filing.fy && filing.filed <= fyEndDate(filing.fy)) bad.push({ filing, why: `before ${fyLabel(filing.fy)} had ended` })
  }
  if (bad.length === 0) return { findings: [], disputed: new Set() }
  return {
    disputed: new Set(bad.map((b) => b.filing.row)),
    findings: [{
      key: 'date-impossible', kind: 'date-impossible', severity: 'medium', handling: 'left-as-filed',
      title: `${bad.length === 1 ? 'A filing date' : `${bad.length} filing dates`} can’t be right`,
      problem: `${shortList([...groupBy(bad, (b) => b.why)].map(reason), 3)}.`,
      handled: 'We kept each date as filed, marked it as unreliable, and left it out of the story.',
      filingIds: [...new Set(bad.map((b) => b.filing.id))], years: [],
      evidence: bad.slice(0, 6).map((b) => ({ label: b.filing.id, value: longDate(b.filing.filed!) })),
    }],
  }
}

/* ---------- Figures that contradict each other ---------- */

export function checkFigures(accounts: Map<string, YearAccounts>): Finding[] {
  const odd = [...accounts].filter(([, a]) => a.shown.revenueInr !== null && a.shown.profitInr !== null && a.shown.revenueInr > 0 && a.shown.profitInr > a.shown.revenueInr)
  if (odd.length === 0) return []
  return [{
    key: 'profit-exceeds-revenue', kind: 'profit-exceeds-revenue', severity: 'medium', handling: 'left-as-filed',
    title: 'Profit is higher than revenue',
    problem: `This happens in ${yearsText(odd.map(([fy]) => fy))}. It is possible, for example after selling property, but unusual.`,
    handled: 'We show the figures as filed. Check the accounts for one-off income.',
    filingIds: odd.map(([, a]) => a.filingId), years: odd.map(([fy]) => fy),
    evidence: odd.slice(0, 4).map(([fy, a]) => ({ label: fy, value: `${formatInr(a.shown.profitInr!)} profit on ${formatInr(a.shown.revenueInr!)}` })),
  }]
}

/* ---------- Directors ---------- */

export function traceDirectors(filings: Filing[]): { directors: DirectorRecord[]; findings: Finding[] } {
  const directors: DirectorRecord[] = []
  const odd: Array<{ filing: Filing; why: string }> = []
  const serving = (name: string) => directors.find((d) => !d.left && sameName(d.name, name))
  let short: Filing | null = null

  const events = [...byDate(filings), ...filings.filter((f) => !f.filed)]
  for (const f of events) {
    if (f.form === 'incorporation') {
      for (const name of f.directors) if (!serving(name)) directors.push({ name, joined: f.filed, left: null, first: true })
    } else if (f.form === 'director-joined' && f.person) {
      if (serving(f.person)) odd.push({ filing: f, why: `${f.person} joins but was already a director` })
      else directors.push({ name: f.person, joined: f.filed, left: null, first: false })
    } else if (f.form === 'director-left' && f.person) {
      const director = serving(f.person)
      if (director) director.left = f.filed ?? 'unknown'
      else {
        odd.push({ filing: f, why: `${f.person} leaves but was never listed as joining` })
        directors.push({ name: f.person, joined: null, left: f.filed ?? 'unknown', first: false })
      }
      if (directors.filter((d) => !d.left).length < RULES.minDirectors) short = f
    }
  }

  const findings: Finding[] = []
  if (odd.length) {
    findings.push({
      key: 'director-mismatch', kind: 'director-mismatch', severity: 'medium', handling: 'left-as-filed',
      title: 'Director changes don’t add up',
      problem: `${shortList(odd.map((o) => o.why), 3)}.`,
      handled: 'We list each change as filed. A form is probably missing from the file.',
      filingIds: [...new Set(odd.map((o) => o.filing.id))], years: [], evidence: [],
    })
  }
  const now = directors.filter((d) => !d.left)
  if (short && now.length < RULES.minDirectors) {
    findings.push({
      key: 'director-count', kind: 'director-mismatch', severity: 'medium', handling: 'left-as-filed',
      title: `Only ${plural(now.length, 'current director')} on file`,
      problem: `A private company needs at least two. The last departure on file is ${short.id}${now.length ? `, leaving ${list(now.map((d) => d.name))}` : ''}.`,
      handled: 'We show the board as filed. An appointment may be missing from the file.',
      filingIds: [short.id], years: [], evidence: [],
    })
  }
  return { directors, findings }
}
