import { useState } from 'react'
import { longDate, type CompanyStory, type FormType, type YearStory } from '../engine'
import { EventList } from './EventList'
import { nowrap } from './nowrap'
import { Segmented } from './Segmented'
import { YearProblems } from './YearReader'

type Filter = 'all' | 'board' | 'money' | 'problems'

const FORMS: Record<'board' | 'money', FormType[]> = {
  board: ['incorporation', 'director-joined', 'director-left'],
  money: ['incorporation', 'share-allotment', 'loan-registered', 'loan-repaid'],
}
const NOTHING: Record<Filter, string> = {
  all: 'No filings could be placed on a timeline.',
  board: 'No director changes on file.',
  money: 'No shares or loans on file.',
  problems: 'No year has a problem.',
}
/** Long histories open on their latest years. */
const FIRST_YEARS = 9

/** Every year in order, with everything filed in it. */
export function Timeline({ story }: { story: CompanyStory }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [showEarlier, setShowEarlier] = useState(false)

  const eventsFor = (y: YearStory) => (filter === 'board' || filter === 'money' ? y.events.filter((e) => FORMS[filter].includes(e.type)) : y.events)
  const matching = story.years.filter((y) => (filter === 'all' ? true : filter === 'problems' ? y.findingKeys.length > 0 : eventsFor(y).length > 0))
  const hidden = !showEarlier && matching.length > FIRST_YEARS + 2 ? matching.length - FIRST_YEARS : 0
  const full = filter === 'all' || filter === 'problems'

  return (
    <section id="timeline" className="mt-16 scroll-mt-20 border-t border-line pt-10 sm:mt-20" aria-labelledby="timeline-title">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <h2 id="timeline-title" className="text-3xl font-semibold tracking-tight">Year by year</h2>
        <Segmented<Filter> label="Show on the timeline" value={filter} onChange={(f) => { setFilter(f); setShowEarlier(false) }}
          options={[{ value: 'all', label: 'All' }, { value: 'board', label: 'Board' }, { value: 'money', label: 'Shares, loans' }, { value: 'problems', label: 'Problems' }]} />
      </div>

      {matching.length === 0 && <p className="mt-8 text-soft">{NOTHING[filter]}</p>}
      {hidden > 0 && (
        <button type="button" onClick={() => setShowEarlier(true)} className="mt-8 font-medium text-brand-deep underline underline-offset-4 hover:text-ink">
          Show {hidden} earlier years, from FY {matching[0]!.fy}
        </button>
      )}
      <ol className="mt-6">
        {matching.slice(hidden).map((y) => (
          <li key={y.fy} className="grid gap-x-14 gap-y-3 border-t border-line py-6 first:border-t-0 lg:grid-cols-[7rem_minmax(0,6fr)_minmax(0,5fr)]">
            <p className="text-xl font-semibold tracking-tight tabular-nums">{y.fy}</p>
            <div className={full ? '' : 'hidden'}>
              <h3 className="text-lg leading-snug font-semibold">{nowrap(y.headline)}</h3>
              <p className="mt-1.5 max-w-[60ch] leading-relaxed">{nowrap(y.detail)}</p>
              {y.sources.length > 0 && (
                <p className="mt-2 text-sm leading-relaxed text-soft">
                  {y.sources.map((s) => `${s.label} ${s.filingId}${s.filed ? `, filed ${longDate(s.filed)}` : ''}`).join('. ')}.
                </p>
              )}
              <YearProblems year={y} story={story} />
            </div>
            {eventsFor(y).length > 0 && <div className={full ? '' : 'lg:col-span-2'}><EventList key={filter} events={eventsFor(y)} first={3} /></div>}
          </li>
        ))}
      </ol>
      {full && filter === 'all' && story.undated.length > 0 && (
        <div className="border-t border-line py-6">
          <h3 className="text-lg font-semibold">Not placed in any year</h3>
          <p className="mt-1 mb-4 text-soft">The date on these is missing, or can’t be right.</p>
          <EventList events={story.undated} />
        </div>
      )}
    </section>
  )
}
