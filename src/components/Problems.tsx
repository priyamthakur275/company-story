import { useState } from 'react'
import type { CompanyStory, Finding, Handling, Severity } from '../engine'
import { problemId } from './anchors'
import { nowrap } from './nowrap'

const GROUPS: Array<{ severity: Severity; title: string; about: string }> = [
  { severity: 'high', title: 'Could change your view', about: 'Read these before relying on the figures.' },
  { severity: 'medium', title: 'Worth knowing', about: 'These would give wrong numbers if ignored.' },
  { severity: 'low', title: 'Minor', about: 'These don’t change the story.' },
]

const HANDLING: Record<Handling, string> = {
  adjusted: 'Adjusted and marked',
  converted: 'Converted',
  sorted: 'Sorted',
  merged: 'Counted once',
  superseded: 'Newer version used',
  'left-as-filed': 'Left as filed',
  skipped: 'Skipped',
  'left-blank': 'Left blank',
}

/** Every problem found, what it was and what was done about it. The engine writes the words; this only lays them out. */
export function Problems({ story }: { story: CompanyStory }) {
  const { findings, counts } = story
  return (
    <section id="problems" className="mt-16 scroll-mt-20 border-t border-line pt-10 sm:mt-20" aria-labelledby="problems-title">
      <h2 id="problems-title" className="text-3xl font-semibold tracking-tight">
        {findings.length === 0 ? 'No problems found in the data' : `${findings.length} ${findings.length === 1 ? 'problem' : 'problems'} in the data, and how we handled ${findings.length === 1 ? 'it' : 'them'}`}
      </h2>
      <p className="mt-3 max-w-[65ch] leading-relaxed text-soft">
        We checked {counts.rowsInFile.toLocaleString('en-IN')} {counts.rowsInFile === 1 ? 'row' : 'rows'}. Nothing you see here was changed without saying so, and the filed values are always kept.
      </p>
      {GROUPS.map(({ severity, title, about }) => {
        const group = findings.filter((f) => f.severity === severity)
        if (group.length === 0) return null
        return (
          <div key={severity} className="mt-10">
            <div className="border-b-2 border-ink pb-2">
              <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
              <p className="text-soft">{about}</p>
            </div>
            {group.map((f) => <Problem key={f.key} finding={f} />)}
          </div>
        )
      })}
    </section>
  )
}

function Problem({ finding: f }: { finding: Finding }) {
  const [open, setOpen] = useState(false)
  const extras = f.filingIds.length > 0 || f.evidence.length > 0
  // On a phone, all but the serious problems keep their explanation in view and fold only the filing numbers and raw values.
  const folds = f.severity !== 'high' && extras
  const folded = folds && !open
  return (
    <article id={problemId(f.key)} className="grid scroll-mt-28 lg:scroll-mt-16 gap-x-14 gap-y-3 border-b border-line py-6 target:bg-caution-wash target:shadow-[0_0_0_1rem_var(--color-caution-wash)] lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <div>
        <h4 className="text-lg leading-snug font-semibold wrap-anywhere">{nowrap(f.title)}</h4>
        <p className="mt-1.5 text-sm font-medium">{HANDLING[f.handling]}</p>
        {f.filingIds.length > 0 && (
          <p className={`mt-0.5 text-sm wrap-anywhere text-soft ${folded ? 'max-sm:hidden' : ''}`}>
            {f.filingIds.length === 1 ? 'Filing' : 'Filings'} {f.filingIds.slice(0, 12).join(', ')}{f.filingIds.length > 12 && ` and ${f.filingIds.length - 12} more`}
          </p>
        )}
      </div>
      <div className="max-w-[68ch] leading-relaxed wrap-anywhere">
        <p>{nowrap(f.problem)}</p>
        <p className="mt-2"><strong className="font-semibold">What we did:</strong> {nowrap(f.handled)}</p>
        {f.evidence.length > 0 && (
          <dl className={`mt-4 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-5 gap-y-1.5 rounded-lg bg-wash px-4 py-3 text-[15px] leading-snug sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-x-6 ${folded ? 'max-sm:hidden' : ''}`}>
            {f.evidence.map((e, i) => (
              <div key={i} className="contents">
                <dt className="text-soft">{e.label}</dt>
                <dd className="tabular-nums">{nowrap(e.value)}</dd>
              </div>
            ))}
          </dl>
        )}
        {folds && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
            className="mt-2 py-1 font-medium text-brand-deep underline underline-offset-4 hover:text-ink sm:hidden">
            {open ? 'Hide filed values' : 'Show filed values'}
          </button>
        )}
      </div>
    </article>
  )
}
