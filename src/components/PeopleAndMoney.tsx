import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatInr, longDate, type CompanyStory, type DirectorRecord, type LoanRecord } from '../engine'
import { problemId } from './anchors'
import { DateInDoubt } from './EventList'
import { nowrap } from './nowrap'
import { ShowMore } from './ShowMore'

const count = (n: number) => n.toLocaleString('en-IN')
const row = 'border-b border-line py-3 leading-snug wrap-anywhere'

/** Who runs it, who owns it, and what it has raised and borrowed. */
export function PeopleAndMoney({ story }: { story: CompanyStory }) {
  const current = story.directors.filter((d) => !d.left)
  const past = story.directors.filter((d) => d.left).reverse()
  return (
    <section id="people" className="mt-16 scroll-mt-20 border-t border-line pt-10 sm:mt-20" aria-labelledby="people-title">
      <h2 id="people-title" className="text-3xl font-semibold tracking-tight">Directors, owners and loans</h2>
      <p className="mt-3 max-w-[65ch] text-soft">Dates are when each form was filed. The event itself may be a little earlier.</p>
      <div className="mt-8 grid gap-x-14 gap-y-12 lg:grid-cols-3">
        <Block title={current.length ? `${count(current.length)} ${current.length === 1 ? 'director' : 'directors'} on the board` : 'Directors'} empty={story.directors.length === 0 && 'No directors on file.'}>
          <ShowMore items={[...current, ...past]} first={8} noun="directors">
            {(d, i) => (
              <li key={i} className={row}>
                <span className={`line-clamp-2 font-medium ${d.left ? 'text-soft' : ''}`}>{d.name}</span>
                <span className="text-sm text-soft">{served(d)}</span>
              </li>
            )}
          </ShowMore>
        </Block>

        <div className="space-y-12">
          <Block title="Shareholders" empty={story.shareholders.length === 0 && 'No annual returns on file, so the number of shareholders is unknown.'}>
            <ShowMore items={shareholderRows(story)} first={6} noun="years">
              {(r) => (
                <li key={r.label} className={`${row} flex items-baseline justify-between gap-4`}>
                  <span className="text-soft">{r.label}</span>
                  <span className={r.known ? 'text-lg font-semibold' : 'text-sm text-soft'}>{r.value}</span>
                </li>
              )}
            </ShowMore>
          </Block>
          <Block title="Money from owners" empty={story.capital.length === 0 && 'No capital or share issues on file.'}>
            <ShowMore items={story.capital} first={5} noun="share issues">
              {(c, i) => (
                <li key={i} className={row}>
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="font-medium">{c.label}</span>
                    <span className="shrink-0 text-lg font-semibold">{c.amountInr === null ? 'Not given' : formatInr(c.amountInr)}</span>
                  </span>
                  <span className="text-sm text-soft">
                    {c.date ? longDate(c.date) : 'No readable date'}
                    {c.shares !== null && `, ${count(c.shares)} shares`}
                    {c.pricePerShareInr !== null && ` at ₹${c.pricePerShareInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })} each`}
                    , {c.filingId}
                  </span>
                  {c.dateDisputed && <DateInDoubt />}
                </li>
              )}
            </ShowMore>
          </Block>
        </div>

        <Block title="Loans" empty={story.loans.length === 0 && 'No loans on file.'}>
          <ShowMore items={story.loans} first={6} noun="loans">{(l, i) => <Loan key={i} loan={l} />}</ShowMore>
        </Block>
      </div>
    </section>
  )
}

function Block({ title, empty, children }: { title: string; empty: string | false; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="border-b-2 border-ink pb-2 text-lg font-semibold">{title}</h3>
      {empty ? <p className="py-3 text-soft">{empty}</p> : children}
    </div>
  )
}

function served(d: DirectorRecord): string {
  const joined = d.first && d.joined ? `Since incorporation, ${longDate(d.joined)}` : d.joined ? `Joined ${longDate(d.joined)}` : 'No joining form on file'
  if (!d.left) return joined
  return `${d.first && d.joined ? 'First director' : joined}, left ${d.left === 'unknown' ? 'on an unreadable date' : longDate(d.left)}`
}

/** Returns that are years apart get a line saying nobody knows when the number changed. */
function shareholderRows({ shareholders }: CompanyStory) {
  return shareholders.flatMap((s, i) => {
    const before = shareholders[i - 1]
    const gap = before ? Number(s.fy.slice(0, 4)) - Number(before.fy.slice(0, 4)) - 1 : 0
    return [
      ...(before && gap > 0 && before.count !== s.count ? [{ label: `${gap} ${gap === 1 ? 'year' : 'years'} between`, value: 'No return on file', known: false }] : []),
      { label: s.fy, value: count(s.count), known: true },
    ]
  }).reverse()
}

function Loan({ loan: l }: { loan: LoanRecord }) {
  const disputed = l.status === 'repaid-date-disputed'
  return (
    <li className={row}>
      <span className="flex items-baseline justify-between gap-4">
        <span className="line-clamp-3 font-medium">{l.lender}</span>
        <span className="shrink-0 text-lg font-semibold">{l.amountInr === null ? 'Not given' : nowrap(formatInr(l.amountInr))}</span>
      </span>
      <span className="mt-1 block text-sm text-soft">
        {l.registeredId ? `Registered ${l.registered ? longDate(l.registered) : 'on an unreadable date'}, ${l.registeredId}` : 'No registration on file'}
      </span>
      <span className="block text-sm text-soft">
        {l.repaidId ? `Marked repaid ${l.repaid ? longDate(l.repaid) : 'on an unreadable date'}, ${l.repaidId}` : 'No repayment on file'}
      </span>
      {disputed && (
        <span className="mt-2 flex gap-2 rounded-md bg-caution-wash px-3 py-2 text-sm text-caution">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>Repaid before it was registered, so one date is wrong. <a href={`#${problemId(`loan-dates-impossible:${l.registeredId}`)}`} className="font-semibold underline underline-offset-2 hover:text-ink">See what to check</a></span>
        </span>
      )}
    </li>
  )
}
