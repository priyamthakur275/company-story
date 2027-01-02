import { lazy, Suspense, useRef, useState } from 'react'
import { INR_PER_UNIT, longDate, type CompanyStory, type FiguresView } from '../engine'
import { AdjustmentNotes } from './AdjustmentNotes'
import { FiguresTable, type FiguresUnit } from './FiguresTable'
import { KeyFigures } from './KeyFigures'
import { nowrap } from './nowrap'
import { PeopleAndMoney } from './PeopleAndMoney'
import { Problems } from './Problems'
import { Segmented } from './Segmented'
import { Timeline } from './Timeline'
import { useNear } from './useNear'
import { YearReader } from './YearReader'

/** The chart library is most of the download, so it waits until the reader is near the chart. */
const FiguresChart = lazy(() => import('./FiguresChart').then((m) => ({ default: m.FiguresChart })))

interface Props {
  story: CompanyStory
  /** Set when the visitor opened their own file or a test file. */
  sourceName: string | null
  onViewChange: (view: FiguresView) => void
  onOpenFile: () => void
  onReset: () => void
}

/** Address, label, and a shorter label for narrow screens. */
const LINKS = [['#figures', 'Figures', 'Figures'], ['#problems', 'Problems', 'Problems'], ['#timeline', 'Year by year', 'Years'], ['#people', 'Directors, owners, loans', 'People, loans']] as const
/** As tall as the chart, so links further down the page land in the right place while it loads. */
const chartSpace = <div className="h-[37.625rem] max-[360px]:h-[39.125rem] sm:h-[33.5rem]" />
const textButton = 'font-medium text-brand-deep underline underline-offset-4 hover:text-ink'

export function StoryPage({ story, sourceName, onViewChange, onOpenFile, onReset }: Props) {
  const figures = useRef<HTMLElement>(null)
  const nearFigures = useNear(figures)
  const [picked, setPicked] = useState<string | null>(null)
  const [unit, setUnit] = useState<FiguresUnit>(() => (story.years.some((y) => Math.abs(y.accounts?.shown.revenueInr ?? 0) >= INR_PER_UNIT.crores) ? 'crores' : 'lakhs'))
  // Opens on the latest year with figures.
  const selected = story.years.find((y) => y.fy === (picked ?? story.latest?.fy)) ?? story.years.at(-1)
  const { latestFiling, accountsTo } = story.coverage
  const links = LINKS.filter(([href]) => href !== '#figures' || selected)
  const serious = story.findings.filter((f) => f.severity === 'high').length

  return (
    <>
      <header className="print:hidden sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-5">
          <p className={`shrink-0 font-medium ${story.adjustments.length ? 'hidden sm:block' : ''}`}>A company’s story</p>
          <nav aria-label="Sections" className="mr-auto hidden gap-5 text-sm lg:flex">
            {links.map(([href, label]) => <a key={href} href={href} className="text-soft hover:text-ink hover:underline hover:underline-offset-4">{label}</a>)}
          </nav>
          {story.adjustments.length > 0 && (
            <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
              <span aria-hidden className="text-sm text-soft">Figures shown</span>
              <Segmented<FiguresView> label="Figures shown" value={story.view} onChange={onViewChange}
                options={[{ value: 'adjusted', label: 'Adjusted' }, { value: 'as-filed', label: 'As filed' }]} />
            </div>
          )}
        </div>
        <nav aria-label="Sections" className="border-t border-line lg:hidden">
          <div className="mx-auto flex max-w-6xl justify-between px-3 text-sm sm:justify-start sm:gap-4">
            {links.map(([href, , label]) => <a key={href} href={href} className="px-2 py-2.5 font-medium whitespace-nowrap text-brand-deep hover:text-ink hover:underline hover:underline-offset-4 max-[360px]:px-1.5">{label}</a>)}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-24">
        <section className="pt-10 sm:pt-16" aria-labelledby="headline">
          <p className="mb-3 line-clamp-3 text-lg font-medium wrap-anywhere text-brand-deep sm:text-xl" title={story.company}>{story.company}</p>
          <h1 id="headline" className="max-w-4xl text-[2rem] leading-[1.12] font-semibold tracking-[-0.025em] sm:text-5xl">{nowrap(story.headline)}</h1>
          <p className="mt-4 text-soft">
            {accountsTo ? `Accounts up to FY ${accountsTo}.` : 'No accounts on file.'}
            {latestFiling && ` Latest filing ${longDate(latestFiling)}.`}
          </p>
          <p className="print:hidden mt-1.5 flex flex-wrap gap-x-5 gap-y-1 wrap-anywhere text-soft">
            {sourceName !== null && <span>Showing: {sourceName}</span>}
            <button type="button" className={textButton} onClick={onOpenFile}>Open another file</button>
            {sourceName !== null && <button type="button" className={textButton} onClick={onReset}>Back to Tarangini Packaging</button>}
          </p>

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
            <div className="max-w-[62ch] space-y-4 text-lg leading-relaxed">
              {story.summary.map((line) => <p key={line} className="wrap-anywhere">{nowrap(line)}</p>)}
              {story.findings.length > 0 && (
                <p><a href="#problems" className={textButton}>
                  We found {story.findings.length} {story.findings.length === 1 ? 'problem' : 'problems'} in the data{serious > 0 && `, ${serious === story.findings.length ? 'serious enough to' : `${serious} of which could`} change your view`}
                </a></p>
              )}
            </div>
            <KeyFigures story={story} />
          </div>
        </section>

        {selected && (
          <section ref={figures} id="figures" className="mt-16 scroll-mt-20 lg:scroll-mt-10 border-t border-line pt-10 sm:mt-20" aria-label="Revenue and profit">
            {/* On a phone the year's text comes straight after the chart, so a tap shows its result without scrolling far. */}
            <div className="grid gap-8 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-5">
              {story.latest ? (
                <Suspense fallback={chartSpace}>
                  {nearFigures ? <FiguresChart story={story} selected={selected.fy} onSelect={setPicked} unit={unit} onUnitChange={setUnit} /> : chartSpace}
                </Suspense>
              ) : (
                <div>
                  <h2 className="text-3xl font-semibold tracking-tight">Nothing to chart yet</h2>
                  <p className="mt-2 max-w-[52ch] leading-relaxed text-soft">This file has no accounts with revenue we can read. The chart needs at least one year.</p>
                </div>
              )}
              <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><YearReader year={selected} story={story} /></div>
              <AdjustmentNotes story={story} onViewChange={onViewChange} />
            </div>
            {story.latest && <FiguresTable story={story} unit={unit} />}
          </section>
        )}
        <Problems story={story} />
        <Timeline story={story} />
        <PeopleAndMoney story={story} />
        {story.sourceNote && <p className="mt-16 border-t border-line pt-5 text-sm wrap-anywhere text-soft">Note in the file: {story.sourceNote}</p>}
      </main>
    </>
  )
}
