import { TriangleAlert } from 'lucide-react'
import { longDate, type TimelineEvent } from '../engine'
import { nowrap } from './nowrap'
import { ShowMore } from './ShowMore'

export const DateInDoubt = () => (
  <span className="mt-1 flex w-fit items-center gap-1.5 rounded bg-caution-wash px-2 py-1 text-sm text-caution">
    <TriangleAlert size={14} aria-hidden /> Date in doubt
  </span>
)

export function EventList({ events, first = 5 }: { events: TimelineEvent[]; first?: number }) {
  return (
    <ShowMore items={events} first={first} noun="filings" className="space-y-3">
      {(e, i) => (
        <li key={`${e.filingId}-${i}`} className="leading-snug wrap-anywhere">
          <span className="line-clamp-3" title={e.text}>{nowrap(e.text)}</span>
          <span className="mt-0.5 block text-sm text-soft">{e.date ? longDate(e.date) : 'No readable date'}, {e.filingId}</span>
          {e.dateDisputed && <DateInDoubt />}
        </li>
      )}
    </ShowMore>
  )
}
