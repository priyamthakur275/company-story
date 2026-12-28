import { fyStart } from './dates'
import { formatInr, formatPct, formatReported, INR_PER_UNIT, toInr, UNITS } from './money'
import { RULES } from './rules'
import { fyLabel, list, plural } from './text'
import type { Adjustment, Finding, Unit, YearAccounts } from './types'

/**
 * Step 4. Finds years whose unit label is probably wrong.
 *
 * 1. Split the years wherever revenue jumps or drops by 20 times or more.
 * 2. A run of years with a cliff on both sides, in opposite directions, is a suspect.
 * 3. Try the other units on it. A fit must bring both sides within 5 times.
 * 4. Check margin. A wrong label scales revenue and profit together, so margin survives.
 *    In a real 99% collapse it would not.
 * 5. Adjust only if all of that holds and the suspect run is the minority. Otherwise flag it and leave it.
 *
 * A cliff at the first or last year has a neighbour on one side only, so it is never adjusted.
 */

interface Point {
  fy: string
  accounts: YearAccounts
  revenue: number
  profit: number | null
}
type Run = { from: number; to: number }
type Margin = 'holds' | 'breaks' | 'unknown'

export function checkUnits(accounts: Map<string, YearAccounts>): { accounts: Map<string, YearAccounts>; adjustments: Adjustment[]; findings: Finding[] } {
  const points: Point[] = [...accounts]
    .sort(([a], [b]) => fyStart(a) - fyStart(b))
    .filter(([, a]) => a.asFiled.revenueInr !== null && a.asFiled.revenueInr > 0)
    .map(([fy, a]) => ({ fy, accounts: a, revenue: a.asFiled.revenueInr!, profit: a.asFiled.profitInr }))
  const out = new Map(accounts)
  const findings: Finding[] = []

  // Each pass fixes one run and joins it to its neighbours, so this ends after at most one pass per year.
  for (;;) {
    const runs = splitAtCliffs(points)
    const fixes = runs.slice(1, -1).flatMap((run, k) => {
      const factor = fittingFactor(points, run)
      const size = run.to - run.from + 1
      if (factor === null || size * 2 >= points.length || marginCheck(points, run) !== 'holds') return []
      const joined = runs[k + 2]!.to - runs[k]!.from + 1
      return [{ run, factor, size, joined }]
    })
    const best = fixes.sort((a, b) => a.size - b.size || b.joined - a.joined)[0]
    if (!best) break

    findings.push(adjustedFinding(points, best.run, best.factor))
    for (let i = best.run.from; i <= best.run.to; i++) {
      const p = points[i]!
      const unit = relabel(p.accounts.reported.unit!, best.factor)!
      const shown = { revenueInr: toInr(p.accounts.reported.revenue, unit), profitInr: toInr(p.accounts.reported.profit, unit) }
      const updated = { ...p.accounts, shown, adjustedUnit: unit }
      out.set(p.fy, updated)
      points[i] = { ...p, accounts: updated, revenue: shown.revenueInr!, profit: shown.profitInr }
    }
  }

  findings.push(...remainingSuspects(points))
  const adjustments = points.flatMap(({ fy, accounts: a }) =>
    a.adjustedUnit ? [{ fy, filingId: a.filingId, from: a.reported.unit!, to: a.adjustedUnit, revenue: a.reported.revenue! }] : [])
  return { accounts: out, adjustments, findings }
}

function splitAtCliffs(points: Point[]): Run[] {
  const runs: Run[] = []
  let from = 0
  for (let i = 1; i <= points.length; i++) {
    if (i === points.length || ratio(points[i - 1]!.revenue, points[i]!.revenue) >= RULES.cliffRatio) {
      runs.push({ from, to: i - 1 })
      from = i
    }
  }
  return runs
}

/** Size of a change regardless of direction, always 1 or more. */
const ratio = (a: number, b: number) => Math.max(a, b) / Math.min(a, b)

/** The unit whose value is `factor` times this one: lakhs × 100 = crores. */
function relabel(unit: Unit, factor: number): Unit | null {
  return UNITS.find((u) => Math.abs(INR_PER_UNIT[u] / INR_PER_UNIT[unit] / factor - 1) < 1e-9) ?? null
}

const FACTORS = [...new Set(UNITS.flatMap((a) => UNITS.filter((b) => b !== a).map((b) => INR_PER_UNIT[a] / INR_PER_UNIT[b])))]

/** The unit change that brings a run level with every neighbour it has, or null if none does. */
function fittingFactor(points: Point[], run: Run): number | null {
  const before = points[run.from - 1]
  const after = points[run.to + 1]
  if (before && after && before.revenue > points[run.from]!.revenue !== after.revenue > points[run.to]!.revenue) return null
  const years = points.slice(run.from, run.to + 1)
  const fits = FACTORS.flatMap((factor) => {
    if (!years.every((p) => p.accounts.reported.unit && relabel(p.accounts.reported.unit, factor))) return []
    const gaps = [
      before ? ratio(before.revenue, points[run.from]!.revenue * factor) : 1,
      after ? ratio(after.revenue, points[run.to]!.revenue * factor) : 1,
    ]
    return Math.max(...gaps) <= RULES.plausibleRatio ? [{ factor, gap: gaps[0]! * gaps[1]! }] : []
  })
  return fits.sort((a, b) => a.gap - b.gap)[0]?.factor ?? null
}

const margin = (p: Point | undefined) => (p && p.profit !== null ? p.profit / p.revenue : null)

function marginCheck(points: Point[], run: Run): Margin {
  const around = [margin(points[run.from - 1]), margin(points[run.to + 1])].filter((m) => m !== null)
  const inside = points.slice(run.from, run.to + 1).map(margin)
  if (around.length === 0 || inside.some((m) => m === null)) return 'unknown'
  const low = Math.min(...around) - RULES.marginTolerance
  const high = Math.max(...around) + RULES.marginTolerance
  return inside.every((m) => m! >= low && m! <= high) ? 'holds' : 'breaks'
}

function marginEvidence(points: Point[], run: Run) {
  const shown = points.slice(Math.max(0, run.from - 1), run.to + 2)
  const values = shown.flatMap((p) => (margin(p) === null ? [] : [`${p.fy}: ${margin(p)! < 0 ? '−' : ''}${formatPct(margin(p)! * 100)}`]))
  return values.length ? [{ label: 'Profit margin', value: values.join(', ') }] : []
}

function adjustedFinding(points: Point[], run: Run, factor: number): Finding {
  const years = points.slice(run.from, run.to + 1)
  const first = years[0]!
  const from = first.accounts.reported.unit!
  const to = relabel(from, factor)!
  const before = points[run.from - 1]!
  const after = points[run.to + 1]!
  const names = list(years.map((p) => fyLabel(p.fy)))
  const direction = first.revenue < before.revenue ? 'fall' : 'jump'
  const back = direction === 'fall' ? 'grow' : 'fall'
  return {
    key: `unit-mislabelled:${years.map((p) => p.fy).join('+')}`, kind: 'unit-mislabelled', severity: 'high', handling: 'adjusted',
    title: `${names} looks filed in the wrong unit`,
    problem: `Taken literally, revenue would ${direction} from ${formatInr(before.revenue)} to ${formatInr(first.revenue)}, then ${back} to ${formatInr(after.revenue)}. The form says ${from}, but the figures only make sense in ${to}.`,
    handled: `The adjusted view shows ${years.length === 1 ? 'this year' : 'these years'} in ${to}, marked as our reading. Profit margin is in line with the years on either side, which a real change of this size would not leave intact. The as-filed view keeps the original.`,
    filingIds: years.map((p) => p.accounts.filingId), years: years.map((p) => p.fy),
    evidence: [
      ...years.slice(0, 4).map((p) => ({
        label: `${p.fy} revenue`,
        value: `${formatReported(p.accounts.reported.revenue!, p.accounts.reported.unit!)} → ${formatReported(p.accounts.reported.revenue!, relabel(p.accounts.reported.unit!, factor)!)}`,
      })),
      ...marginEvidence(points, run),
    ],
  }
}

/** Cliffs that survive: worth a warning, but not enough evidence to change a filed figure. */
function remainingSuspects(points: Point[]): Finding[] {
  const runs = splitAtCliffs(points)
  if (runs.length < 2) return []
  const longest = Math.max(...runs.map((r) => r.to - r.from))
  const main = runs.findIndex((r) => r.to - r.from === longest)
  const suspects = runs.map((run, k) => {
    const factor = fittingFactor(points, run)
    const check = marginCheck(points, run)
    const atEdge = k === 0 || k === runs.length - 1
    // A company's first or last year can really be tiny. Without a margin match it is just a small year.
    if (factor === null || (atEdge && check === 'breaks')) return null
    const years = points.slice(run.from, run.to + 1)
    const from = years[0]!.accounts.reported.unit!
    const reason = atEdge
      ? 'There is a year to compare with on one side only'
      : check === 'breaks' ? 'Profit margin changed as well, so the swing may be real'
      : check === 'unknown' ? 'There is no profit figure to test the idea against'
      : `Too many years are affected to tell which side is wrong`
    return {
      key: `unit-suspect:${years.map((p) => p.fy).join('+')}`, kind: 'unit-suspect', severity: 'high', handling: 'left-as-filed',
      title: `${list([years[0]!, ...(years.length > 1 ? [years.at(-1)!] : [])].map((p) => fyLabel(p.fy)))} may be in the wrong unit`,
      problem: `Revenue here is out of scale with the ${plural(points.length - years.length, 'other year')}. It would fit if the form meant ${relabel(from, factor)} instead of ${from}.`,
      handled: `We left the figures as filed. ${reason}, so check the original form.`,
      filingIds: years.map((p) => p.accounts.filingId), years: years.map((p) => p.fy),
      evidence: [
        ...years.slice(0, 3).map((p) => ({ label: `${p.fy} revenue`, value: formatInr(p.revenue) })),
        ...marginEvidence(points, run),
      ],
    } satisfies Finding
  })
  // Suspect the shorter runs first. Point at the longest only if nothing else explains the cliff.
  const others = suspects.filter((s, k) => s !== null && k !== main)
  return (others.length ? others : [suspects[main]]).filter((s) => s !== null && s !== undefined)
}
