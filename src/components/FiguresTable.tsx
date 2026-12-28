import { formatPct, INR_PER_UNIT, type CompanyStory } from '../engine'

export type FiguresUnit = 'crores' | 'lakhs'

/** The same numbers as the chart, in the same unit, for anyone who would rather read or copy them. */
export function FiguresTable({ story, unit }: { story: CompanyStory; unit: FiguresUnit }) {
  const money = (inr: number | null | undefined) =>
    inr === null || inr === undefined ? 'Not on file'
      : `${inr < 0 ? '−' : ''}${(Math.abs(inr) / INR_PER_UNIT[unit]).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const flagged = new Set(story.adjustments.map((a) => a.fy))
  const suffix = unit === 'crores' ? '₹ crore' : '₹ lakh'
  return (
    <details className="group mt-8">
      <summary className="w-fit cursor-pointer rounded font-medium text-brand-deep hover:text-ink">
        <span className="group-open:hidden">Show these figures as a table</span>
        <span className="hidden group-open:inline">Hide the table</span>
      </summary>
      <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Revenue and profit by year">
        <table className="w-full min-w-[38rem] text-left tabular-nums">
          <thead>
            <tr className="border-b-2 border-ink text-sm">
              <th scope="col" className="py-2 pr-4 font-semibold">Year</th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">Revenue, {suffix}</th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">Profit or loss, {suffix}</th>
              <th scope="col" className="py-2 pr-8 text-right font-semibold">Margin</th>
              <th scope="col" className="py-2 font-semibold">Source</th>
            </tr>
          </thead>
          <tbody>
            {story.years.map((y) => (
              <tr key={y.fy} className={`border-b border-line ${y.accounts ? '' : 'text-soft'}`}>
                <th scope="row" className="py-2.5 pr-4 font-medium whitespace-nowrap">{y.fy}</th>
                <td className="py-2.5 pr-4 text-right">{money(y.accounts?.shown.revenueInr)}</td>
                <td className={`py-2.5 pr-4 text-right ${y.tone === 'loss' ? 'text-loss' : ''}`}>{money(y.accounts?.shown.profitInr)}</td>
                <td className="py-2.5 pr-8 text-right">{y.marginPct === null ? '' : `${y.marginPct < 0 ? '−' : ''}${formatPct(y.marginPct)}`}</td>
                <td className="py-2.5">
                  {y.accounts?.filingId}
                  {flagged.has(y.fy) && <span className="text-caution">{story.view === 'adjusted' ? ', unit adjusted' : ', unit in doubt'}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
