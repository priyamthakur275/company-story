/** Everything the engine hands to the UI. No React, no DOM, no formatting beyond plain sentences. */

export type Unit = 'rupees' | 'lakhs' | 'crores'
export type Severity = 'high' | 'medium' | 'low'

/** What the engine did about a problem. The UI shows this next to every finding. */
export type Handling =
  | 'adjusted' // the displayed figure differs from the filed one, and says so
  | 'converted' // same value, different notation (units, date formats)
  | 'sorted' // put in date order
  | 'merged' // an exact repeat was counted once
  | 'superseded' // a later version replaced an earlier one
  | 'left-as-filed' // flagged, and deliberately not changed
  | 'skipped' // the row could not be used at all
  | 'left-blank' // nothing usable was filed, so nothing is shown

export type FindingKind =
  | 'unit-mislabelled'
  | 'unit-suspect'
  | 'mixed-units'
  | 'duplicate'
  | 'id-reused'
  | 'revised'
  | 'missing-accounts'
  | 'missing-annual-returns'
  | 'loan-dates-impossible'
  | 'loan-unmatched'
  | 'date-format'
  | 'date-unreadable'
  | 'date-impossible'
  | 'out-of-order'
  | 'figure-unreadable'
  | 'figure-impossible'
  | 'profit-exceeds-revenue'
  | 'year-unreadable'
  | 'row-skipped'
  | 'row-incomplete'
  | 'form-unknown'
  | 'director-mismatch'

export interface Evidence {
  label: string
  value: string
}

export interface Finding {
  /** Stable across runs, so the UI can link a chart point to its explanation. */
  key: string
  kind: FindingKind
  severity: Severity
  title: string
  problem: string
  handling: Handling
  /** Plain-English account of what was done, and why. */
  handled: string
  filingIds: string[]
  years: string[]
  evidence: Evidence[]
}

export type FormType =
  | 'incorporation'
  | 'accounts'
  | 'annual-return'
  | 'share-allotment'
  | 'loan-registered'
  | 'loan-repaid'
  | 'director-joined'
  | 'director-left'
  | 'other'

/** One row of the file after shape checks and date parsing. `raw` is never modified. */
export interface Filing {
  id: string
  /** Position in the source array, starting at 0. */
  row: number
  form: FormType
  formLabel: string
  /** ISO yyyy-mm-dd, or null when the date could not be read. */
  filed: string | null
  filedRaw: string | null
  fy: string | null
  note: string | null
  unit: Unit | null
  revenue: number | null
  profit: number | null
  shareholders: number | null
  shares: number | null
  /** Capital at incorporation, money raised, or loan amount. */
  amountInr: number | null
  directors: string[]
  person: string | null
  lender: string | null
  raw: Readonly<Record<string, unknown>>
}

export interface Money {
  revenueInr: number | null
  profitInr: number | null
}

export interface SupersededAccounts extends Money {
  filingId: string
  filed: string | null
}

export interface YearAccounts {
  filingId: string
  filed: string | null
  /** Exactly what the form says. */
  reported: { unit: Unit | null; revenue: number | null; profit: number | null }
  /** The form's figures converted with the form's own unit label. */
  asFiled: Money
  /** What the page uses. Equal to `asFiled` unless `adjustedUnit` is set. */
  shown: Money
  adjustedUnit: Unit | null
  superseded: SupersededAccounts[]
}

/** A year shown in a different unit from the one on its form. */
export interface Adjustment {
  fy: string
  filingId: string
  from: Unit
  to: Unit
  /** The number on the form, which stays the same in either unit. */
  revenue: number
}

/** `adjusted` corrects units with strong evidence. `as-filed` uses every label exactly as written. */
export type FiguresView = 'adjusted' | 'as-filed'

export type Growth =
  | { status: 'ok'; pct: number; ratio: number; from: string; againstPartYear: boolean }
  | { status: 'across-gap'; pct: number; ratio: number; from: string; yearsApart: number }
  | { status: 'none' }

export interface TimelineEvent {
  filingId: string
  type: FormType
  date: string | null
  fy: string | null
  text: string
  /** Set when a finding says this date cannot be relied on. */
  dateDisputed: boolean
}

export interface YearSource {
  label: 'Accounts' | 'Annual return' | 'Replaced accounts'
  filingId: string
  filed: string | null
}

export type YearTone = 'profit' | 'loss' | 'neutral' | 'missing'

export interface YearStory {
  fy: string
  accounts: YearAccounts | null
  /** Months the company existed in this year, or null for a full year. */
  partYearMonths: number | null
  marginPct: number | null
  revenueGrowth: Growth
  shareholders: number | null
  /** The yearly forms these figures come from, including replaced versions. */
  sources: YearSource[]
  events: TimelineEvent[]
  tone: YearTone
  headline: string
  detail: string
  findingKeys: string[]
}

export interface DirectorRecord {
  name: string
  joined: string | null
  left: string | null
  first: boolean
}

export interface LoanRecord {
  lender: string
  amountInr: number | null
  registeredId: string | null
  registered: string | null
  repaidId: string | null
  repaid: string | null
  status: 'open' | 'repaid' | 'repaid-date-disputed' | 'repaid-unmatched'
}

export interface CapitalRecord {
  filingId: string
  date: string | null
  dateDisputed: boolean
  label: 'Starting capital' | 'Shares issued'
  amountInr: number | null
  shares: number | null
  pricePerShareInr: number | null
}

export interface ShareholderPoint {
  filingId: string
  filed: string | null
  fy: string
  count: number
}

export interface CompanyStory {
  company: string
  sourceNote: string | null
  firstFy: string | null
  lastFy: string | null
  incorporated: string | null
  /** The whole story in one line, then in up to three short paragraphs. */
  headline: string
  summary: string[]
  latest: { fy: string; revenueInr: number | null; profitInr: number | null; marginPct: number | null } | null
  /** From the first full year on file to the latest, so a part year can't inflate it. */
  growthSinceStart: { from: string; to: string; ratio: number } | null
  /** What the file covers. A plain fact, not a problem. */
  coverage: { latestFiling: string | null; accountsTo: string | null }
  view: FiguresView
  /** The same in both views, so the page can always point these years out. */
  adjustments: Adjustment[]
  /** Every financial year from first to last, including the ones with nothing filed. */
  years: YearStory[]
  /** Events that belong to no year because their date could not be read. */
  undated: TimelineEvent[]
  directors: DirectorRecord[]
  loans: LoanRecord[]
  capital: CapitalRecord[]
  shareholders: ShareholderPoint[]
  findings: Finding[]
  counts: { rowsInFile: number; filingsUsed: number; yearsWithAccounts: number; yearsTotal: number }
}

export type InputProblem = {
  code: 'nothing-provided' | 'not-json' | 'wrong-shape' | 'no-filings' | 'nothing-usable' | 'too-large'
  title: string
  detail: string
  /** The lines around the fault, so the reader can find it in their own file. */
  excerpt?: Array<{ line: number; text: string; fault: boolean }>
  line?: number
  column?: number
}

export type EngineResult =
  | { status: 'ok'; story: CompanyStory }
  | { status: 'empty'; company: string | null; problem: InputProblem }
  | { status: 'error'; problem: InputProblem }
