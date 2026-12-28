import { formatPct, type CompanyStory, type YearStory } from '../engine'
import { problemId } from './anchors'
import { EventList } from './EventList'
import { nowrap } from './nowrap'

/** The year picked on the chart, in words. This does the job of a tooltip, and works the same by touch, mouse and keyboard. */
export function YearReader({ year, story }: { year: YearStory; story: CompanyStory }) {
  return (
    <div className="h-full lg:border-l lg:border-line lg:pl-8">
      <div aria-live="polite">
        <p className="text-soft">FY {year.fy}</p>
        <h3 className="mt-1 text-2xl leading-tight font-semibold tracking-tight">{nowrap(year.headline)}</h3>
        <p className="mt-3 leading-relaxed">{nowrap(year.detail)}</p>
        {(year.marginPct !== null || year.shareholders !== null) && (
          <p className="mt-3 leading-relaxed text-soft">
            {year.marginPct !== null && `${year.marginPct < 0 ? 'Loss was' : 'Profit was'} ${formatPct(year.marginPct)} of revenue. `}
            {year.shareholders !== null && `The annual return lists ${year.shareholders.toLocaleString('en-IN')} shareholder${year.shareholders === 1 ? '' : 's'}.`}
          </p>
        )}
      </div>
      <YearProblems year={year} story={story} />
      {year.events.length > 0 && (
        <>
          <h4 className="mt-6 mb-2 font-semibold">Also filed that year</h4>
          <EventList key={year.fy} events={year.events} first={3} />
        </>
      )}
    </div>
  )
}

/** Links a year to the problems that touch it. */
export function YearProblems({ year, story }: { year: YearStory; story: CompanyStory }) {
  const problems = story.findings.filter((f) => year.findingKeys.includes(f.key))
  if (problems.length === 0) return null
  return (
    <ul className="mt-3 space-y-1">
      {problems.map((f) => (
        <li key={f.key}><a href={`#${problemId(f.key)}`} className="text-caution underline underline-offset-4 hover:text-ink">{nowrap(f.title)}</a></li>
      ))}
    </ul>
  )
}
