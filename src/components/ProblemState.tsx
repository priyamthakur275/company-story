import type { InputProblem } from '../engine'

export interface Action { label: string; onClick: () => void }

interface Props {
  company?: string | null
  title: string
  detail: string
  excerpt?: InputProblem['excerpt']
  actions: Action[]
}

/** Shown instead of the story when there is nothing to tell, or the file can't be read. Always offers a way on. */
export function ProblemState({ company, title, detail, excerpt, actions }: Props) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-20 sm:py-28">
      {company && <p className="mb-2 text-lg font-medium wrap-anywhere text-brand-deep">{company}</p>}
      <h1 className="text-[2rem] leading-tight font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-3 text-lg leading-relaxed text-soft">{detail}</p>
      {excerpt && (
        <ol className="mt-6 overflow-hidden rounded-lg border border-line font-mono text-sm" aria-label="The lines around the fault">
          {excerpt.map((l) => (
            <li key={l.line} className={`flex gap-4 px-4 py-1.5 ${l.fault ? 'bg-caution-wash text-caution' : 'text-soft'}`}>
              <span className="w-8 shrink-0 text-right tabular-nums">{l.line}</span>
              <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">{l.text || ' '}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-7 flex flex-wrap gap-3">
        {actions.map((a, i) => (
          <button key={a.label} type="button" onClick={a.onClick}
            className={`rounded-md px-4 py-2.5 font-medium ${i === 0 ? 'bg-brand-deep text-white hover:bg-ink' : 'text-brand-deep ring-1 ring-brand-deep ring-inset hover:bg-wash'}`}>
            {a.label}
          </button>
        ))}
      </div>
    </main>
  )
}
