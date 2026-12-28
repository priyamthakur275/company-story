import { useEffect, useId, useRef, useState } from 'react'
import { Bar, BarChart, LabelList, ReferenceLine, ResponsiveContainer, YAxis } from 'recharts'
import { chartSeries, formatInr, INR_PER_UNIT, type CompanyStory, type YearStory, type YearTone } from '../engine'
import type { FiguresUnit } from './FiguresTable'
import { Segmented } from './Segmented'

interface Props {
  story: CompanyStory
  selected: string
  onSelect: (fy: string) => void
  unit: FiguresUnit
  onUnitChange: (unit: FiguresUnit) => void
}

/** Narrowest a year can get and still fit its label. Longer histories scroll sideways. */
const MIN_YEAR_WIDTH = 37
/** Keeps a one- or two-year company from filling the whole width with a single bar. */
const MAX_YEAR_WIDTH = 120
/** Below this, labels shorten and the chart gets lower, so a tapped year's text stays on screen. */
const NARROW_YEAR = 56

/**
 * Revenue and profit in two panels, because profit is about a tenth of revenue and would vanish on a shared scale.
 * Bars, not a line: a line would have to cross the missing year or break in a way that is easy to misread.
 */
export function FiguresChart({ story, selected, onSelect, unit, onUnitChange }: Props) {
  const { years, adjustments, view } = story
  const firstView = useRef(view)
  const [moved, setMoved] = useState(false)
  if (view !== firstView.current && !moved) setMoved(true) // bars move only to show what a switch changed
  const box = useRef<HTMLDivElement>(null)
  const radios = useId()
  const hatch = useId()
  const [yearWidth, setYearWidth] = useState(MIN_YEAR_WIDTH)
  const [scrollable, setScrollable] = useState(false)

  // Start a long history at its latest year, and learn how much room each label has.
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.scrollLeft = el.scrollWidth
    const measure = () => {
      setYearWidth(Math.min(MAX_YEAR_WIDTH, Math.max(MIN_YEAR_WIDTH, el.clientWidth / years.length)))
      setScrollable(el.scrollWidth > el.clientWidth + 1)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [years.length])

  const narrow = yearWidth < NARROW_YEAR
  const revenueHeight = narrow ? 185 : 230
  const profitHeight = narrow ? 115 : 130
  /** An empty slot always says why it is empty, so it can't be mistaken for zero. */
  const gaps = (y: YearStory) => {
    const whole = { top: 24, height: revenueHeight + profitHeight - 36 }
    if (!y.accounts) return [{ ...whole, text: 'No accounts on file', small: false }]
    const { revenueInr, profitInr } = y.accounts.shown
    if (revenueInr === null && profitInr === null) return [{ ...whole, text: 'Figures unreadable', small: false }]
    if (revenueInr === null) return [{ top: 24, height: revenueHeight - 34, text: 'Revenue unreadable', small: false }]
    if (profitInr === null) return [{ top: revenueHeight + 12, height: profitHeight - 24, text: 'Unreadable', small: true }]
    return []
  }
  const flagged = new Set(adjustments.map((a) => a.fy))
  const decimals = unit === 'lakhs' ? (narrow ? 0 : 1) : 2
  const label = (value: number) => `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
  const data = chartSeries(years).map((row) => ({
    fy: row.fy,
    revenue: row.revenueInr === null ? null : row.revenueInr / INR_PER_UNIT[unit],
    profit: row.profitInr === null ? null : row.profitInr / INR_PER_UNIT[unit],
  }))

  const bars = { data, hatch, flagged, hatched: view === 'adjusted', label, animate: moved, maxWidth: Math.min(44, yearWidth * 0.6) }
  const has = (tone: YearTone) => years.some((y) => y.tone === tone)
  const scrolls = scrollable && years.length > 1

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight">Revenue and profit by year</h2>
          <p className="mt-1 text-soft">Pick a year to read what happened.{scrolls && ' Scroll sideways for earlier years.'}</p>
        </div>
        <Segmented<FiguresUnit> label="Chart unit" value={unit} onChange={(u) => { setMoved(true); onUnitChange(u) }}
          options={[{ value: 'crores', label: '₹ crore' }, { value: 'lakhs', label: '₹ lakh' }]} />
      </div>

      <div ref={box} className="mt-6 overflow-x-auto overflow-y-hidden">
        <div className="relative" style={{ minWidth: years.length * MIN_YEAR_WIDTH, maxWidth: years.length * MAX_YEAR_WIDTH }}>
          <fieldset className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))` }}>
            <legend className="sr-only">Financial year</legend>
            {years.map((y) => (
              <label key={y.fy} className="group relative cursor-pointer">
                <input type="radio" name={radios} className="peer sr-only" checked={y.fy === selected} onChange={() => onSelect(y.fy)}
                  aria-label={`${y.fy}: ${describe(y.accounts?.shown)}`} />
                <span className="absolute inset-x-0.5 inset-y-0 rounded-md group-hover:bg-wash peer-checked:bg-[#f3ebf5] peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-brand-deep" />
                {gaps(y).map((g) => (
                  <span key={g.text} aria-hidden style={{ top: g.top, height: g.height }}
                    className="absolute inset-x-1.5 flex items-start justify-center rounded border border-dashed border-[#a9b4bf] pt-3">
                    <span className={`rotate-180 whitespace-nowrap text-soft [writing-mode:vertical-rl] ${g.small ? 'text-[11px]' : 'text-sm'}`}>{g.text}</span>
                  </span>
                ))}
                <span aria-hidden className={`absolute inset-x-0 bottom-0 pb-2.5 text-center tabular-nums ${narrow ? 'text-[11px]' : 'text-xs'} ${y.fy === selected ? 'font-semibold' : 'text-soft'}`}>
                  {narrow ? y.fy.slice(2) : y.fy}
                </span>
              </label>
            ))}
          </fieldset>

          {/* The bars are a picture for the eye only. The radio buttons above carry the same values for screen readers. */}
          <div aria-hidden className="pointer-events-none relative pb-9">
            <Panel {...bars} field="revenue" height={revenueHeight} />
            <Panel {...bars} field="profit" height={profitHeight} />
          </div>
        </div>
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-soft">
        <Key className="bg-brand">Revenue</Key>
        {has('profit') && <Key className="bg-gain">Profit</Key>}
        {has('loss') && <Key className="bg-loss">Loss</Key>}
        {adjustments.length > 0 && view === 'adjusted' && <Key className="border-2 border-caution-line bg-[repeating-linear-gradient(135deg,var(--color-brand)_0_2px,#fff_2px_4px)]">Unit adjusted by us</Key>}
        {years.some((y) => gaps(y).length > 0) && <Key className="border border-dashed border-[#8896a3]">No usable figures, so no estimate</Key>}
      </ul>

    </div>
  )
}

function describe(money: { revenueInr: number | null; profitInr: number | null } | undefined): string {
  if (!money) return 'no accounts on file'
  const { revenueInr, profitInr } = money
  return [
    revenueInr === null ? 'revenue not readable' : `revenue ${formatInr(revenueInr)}`,
    profitInr === null ? 'profit not readable' : `${profitInr < 0 ? 'loss' : 'profit'} ${formatInr(Math.abs(profitInr))}`,
  ].join(', ')
}

const Key = ({ className, children }: { className: string; children: string }) => (
  <li className="flex items-center gap-2"><span aria-hidden className={`size-3 rounded-[3px] ${className}`} />{children}</li>
)

interface PanelProps {
  data: Array<{ fy: string; revenue: number | null; profit: number | null }>
  field: 'revenue' | 'profit'
  height: number
  hatch: string
  flagged: Set<string>
  hatched: boolean
  label: (value: number) => string
  animate: boolean
  maxWidth: number
}

function Panel({ data, field, height, hatch, flagged, hatched, label, animate, maxWidth }: PanelProps) {
  const colour = (value: number) => (field === 'revenue' ? 'var(--color-brand)' : value < 0 ? 'var(--color-loss)' : 'var(--color-gain)')
  const pattern = `${hatch}-${field}`
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart accessibilityLayer={false} data={data} margin={{ top: 30, right: 0, bottom: field === 'profit' ? 22 : 6, left: 0 }} barCategoryGap={0}>
        <defs>
          <pattern id={pattern} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#fff" />
            <rect width="3.5" height="6" fill={colour(1)} />
          </pattern>
        </defs>
        <YAxis hide domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} />
        <ReferenceLine y={0} stroke="#b8c2cc" />
        <Bar dataKey={field} maxBarSize={maxWidth} barSize={maxWidth} isAnimationActive={animate} animationDuration={350}
          shape={(p: unknown) => <Column {...(p as ColumnProps)} fill={flagged.has((p as ColumnProps).payload.fy) && hatched ? `url(#${pattern})` : colour((p as ColumnProps).payload[field] ?? 0)} />}>
          <LabelList dataKey={field} content={(p: unknown) => <Value {...(p as ValueProps)} text={label} flagged={flagged.has(data[(p as ValueProps).index]?.fy ?? '')} />} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

interface ColumnProps { x: number; y: number; width: number; height: number; fill: string; payload: { fy: string; revenue: number | null; profit: number | null } }

/** Rounded at the value end, square on the baseline. Never thinner than 2px, so a tiny figure is still visible. */
function Column({ x, y, width, height, fill }: ColumnProps) {
  if (!Number.isFinite(height)) return null
  const down = height < 0
  const h = Math.max(2, Math.abs(height))
  const base = y + height // Recharts gives losses a negative height, so this is the zero line either way
  const r = Math.min(4, h, width / 2)
  const tip = down ? base + h : base - h
  const s = down ? -1 : 1
  return (
    <path fill={fill} stroke={fill.startsWith('url') ? 'var(--color-caution-line)' : 'none'} strokeWidth={2}
      d={`M${x},${base} V${tip + s * r} Q${x},${tip} ${x + r},${tip} H${x + width - r} Q${x + width},${tip} ${x + width},${tip + s * r} V${base} Z`} />
  )
}

interface ValueProps { x: number; y: number; width: number; height: number; value: number | null; index: number; text: (value: number) => string; flagged: boolean }

function Value({ x, y, width, height, value, text, flagged }: ValueProps) {
  if (value === null || value === undefined) return null
  const below = value < 0
  const words = text(value)
  const cx = x + width / 2
  const top = Math.min(y, y + height)
  const bottom = Math.max(y, y + height)
  const cy = below ? bottom + 15 : top - 8
  const w = words.length * 6.6 + 9
  return (
    <g>
      {flagged && <rect x={cx - w / 2} y={cy - 12.5} width={w} height={17} rx={4} fill="var(--color-caution-wash)" stroke="var(--color-caution-line)" />}
      <text x={cx} y={cy} textAnchor="middle" fontSize={12} fontWeight={500} fill={flagged ? 'var(--color-caution)' : 'var(--color-ink)'}>{words}</text>
    </g>
  )
}
