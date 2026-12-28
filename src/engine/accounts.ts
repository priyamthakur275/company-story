import { fyStart, longDate } from './dates'
import { formatInr, toInr } from './money'
import { capital, fyLabel, groupBy, list, plural } from './text'
import type { Filing, Finding, YearAccounts } from './types'

/** Step 3. One set of accounts per financial year, in rupees, with replaced versions kept. */
export function resolveAccounts(filings: Filing[]): { accounts: Map<string, YearAccounts>; findings: Finding[] } {
  const accounts = new Map<string, YearAccounts>()
  const findings: Finding[] = []
  const usable = filings.filter((f) => f.form === 'accounts' && f.fy)
  const byYear = [...groupBy(usable, (f) => f.fy!)].sort(([a], [b]) => fyStart(a) - fyStart(b))

  for (const [fy, versions] of byYear) {
    const [current, ...older] = [...versions].sort(latestFirst) as [Filing, ...Filing[]]
    const money = (f: Filing) => ({ revenueInr: toInr(f.revenue, f.unit), profitInr: toInr(f.profit, f.unit) })
    accounts.set(fy, {
      filingId: current.id,
      filed: current.filed,
      reported: { unit: current.unit, revenue: current.revenue, profit: current.profit },
      asFiled: money(current),
      shown: money(current),
      adjustedUnit: null,
      superseded: older.map((f) => ({ filingId: f.id, filed: f.filed, ...money(f) })),
    })
    if (older.length === 0) continue

    const now = money(current)
    const before = money(older[0]!)
    const marked = isRevised(current)
    const change = (label: string, a: number | null, b: number | null) =>
      a === null || b === null ? [] : [{ label, value: a === b ? `${formatInr(b)}, unchanged` : `${formatInr(a)} → ${formatInr(b)}` }]
    findings.push({
      key: `revised:${fy}`, kind: 'revised', severity: 'medium', handling: 'superseded',
      title: `${fyLabel(fy)} accounts were filed ${versions.length === 2 ? 'twice' : `${versions.length} times`}`,
      problem: marked
        ? `${current.id} is marked as revised and replaces ${list(older.map((f) => f.id))}.`
        : `${list([...older.map((f) => f.id), current.id])} cover the same year, and none is marked as revised.`,
      handled: marked
        ? 'We used the revised version and kept the earlier figures on record.'
        : 'We used the most recently filed version and kept the earlier figures on record.',
      filingIds: [current.id, ...older.map((f) => f.id)], years: [fy],
      evidence: [
        ...change('Revenue', before.revenueInr, now.revenueInr),
        ...change('Profit', before.profitInr, now.profitInr),
        ...(current.filed ? [{ label: 'Version used', value: `${current.id}, filed ${longDate(current.filed)}` }] : []),
      ],
    })
  }

  const units = groupBy(usable.filter((f) => f.unit), (f) => f.unit!)
  if (units.size > 1) {
    const counts = [...units].map(([unit, list]) => ({ label: capital(unit), value: plural(list.length, 'filing') }))
    findings.push({
      key: 'mixed-units', kind: 'mixed-units', severity: 'medium', handling: 'converted',
      title: `Figures are given in ${units.size === 2 ? 'two' : 'three'} different units`,
      problem: `Accounts are stated in ${list([...units.keys()])}. Read side by side, the numbers can’t be compared.`,
      handled: 'We converted every figure to rupees first, then show them all on one scale.',
      filingIds: [], years: [], evidence: counts,
    })
  }
  return { accounts, findings }
}

const isRevised = (f: Filing) => /\b(revis|amend|restat)/i.test(f.note ?? '')

/** A version marked revised wins; otherwise the later filing date; otherwise the later row. */
function latestFirst(a: Filing, b: Filing): number {
  return Number(isRevised(b)) - Number(isRevised(a)) || (b.filed ?? '').localeCompare(a.filed ?? '') || b.row - a.row
}
