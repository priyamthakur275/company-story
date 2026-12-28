import { TriangleAlert } from 'lucide-react'
import { formatReported, type CompanyStory, type FiguresView } from '../engine'

/** Says which years we changed, why, and how to undo it. Shown in both views so the doubt is never hidden. */
export function AdjustmentNotes({ story, onViewChange }: { story: CompanyStory; onViewChange: (view: FiguresView) => void }) {
  const adjusted = story.view === 'adjusted'
  if (story.adjustments.length === 0) return null
  return (
    <div className="flex gap-2.5 rounded-lg bg-caution-wash px-4 py-3 leading-snug text-caution">
      <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="space-y-1.5">
        {story.adjustments.slice(0, 4).map((a) => (
          <p key={a.fy}>
            {adjusted
              ? `FY ${a.fy} was filed as ${formatReported(a.revenue, a.from)}. We show it in ${a.to}, because only that fits the years around it.`
              : `FY ${a.fy} is shown exactly as filed, at ${formatReported(a.revenue, a.from)}. The unit is probably wrong.`}
          </p>
        ))}
        <button type="button" className="font-semibold underline underline-offset-2 hover:text-ink" onClick={() => onViewChange(adjusted ? 'as-filed' : 'adjusted')}>
          {adjusted ? 'Show as filed' : 'Show adjusted'}
        </button>
      </div>
    </div>
  )
}
