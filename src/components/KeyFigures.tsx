import { formatInr, formatPct, times, type CompanyStory } from '../engine'
import { nowrap } from './nowrap'

/** The latest year at a glance. Every value comes from the story, so it follows the Adjusted / As filed switch. */
export function KeyFigures({ story }: { story: CompanyStory }) {
  const { latest, growthSinceStart } = story
  if (!latest) return null
  const growth = story.years.find((y) => y.fy === latest.fy)?.revenueGrowth
  const loss = latest.profitInr !== null && latest.profitInr < 0
  /** Says so when a comparison rests on a year whose unit we changed, for anyone who reads only this table. */
  const restsOn = (...years: string[]) => {
    const a = story.adjustments.find((x) => years.includes(x.fy))
    if (!a) return undefined
    return story.view === 'adjusted' ? `Uses our adjusted figure for ${a.fy}` : `${a.fy} is as filed, and its unit is in doubt`
  }

  const rows: Array<{ label: string; value: string; tone?: string; cue?: string }> = []
  if (latest.revenueInr !== null) rows.push({ label: 'Revenue', value: formatInr(latest.revenueInr), cue: restsOn(latest.fy) })
  if (latest.profitInr !== null) rows.push({ label: loss ? 'Loss' : 'Profit', value: formatInr(Math.abs(latest.profitInr)), tone: loss ? 'text-loss' : undefined })
  if (latest.marginPct !== null) rows.push({ label: 'Profit margin', value: `${latest.marginPct < 0 ? '−' : ''}${formatPct(latest.marginPct)}` })
  if (growth && growth.status !== 'none') {
    rows.push({
      label: `Revenue against ${growth.from}`,
      value: growth.ratio >= 10 ? times(growth.ratio) : `${growth.pct < 0 ? '−' : '+'}${formatPct(growth.pct)}`,
      cue: restsOn(growth.from),
    })
  }
  if (growthSinceStart && growthSinceStart.from !== (growth?.status !== 'none' ? growth?.from : null)) {
    rows.push({ label: `Revenue against ${growthSinceStart.from}, the first full year`, value: times(growthSinceStart.ratio), cue: restsOn(growthSinceStart.from) })
  }

  return (
    <div>
      <h2 className="border-b-2 border-ink pb-2 font-semibold">FY {latest.fy}, the latest accounts</h2>
      <dl>
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-6 border-b border-line py-3">
            <dt className="text-soft">
              {nowrap(r.label)}
              {r.cue && <span className="mt-0.5 block text-sm text-caution">{nowrap(r.cue)}</span>}
            </dt>
            <dd className={`shrink-0 text-xl font-semibold tracking-tight ${r.tone ?? ''}`}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
