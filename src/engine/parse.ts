import { parseDate, parseFy } from './dates'
import { findJsonFault } from './json'
import { readNumber, readUnit } from './money'
import { RULES } from './rules'
import { fyLabel, plural, shortList } from './text'
import type { EngineResult, Filing, Finding, FormType } from './types'

/**
 * Step 1. Turns unknown input into typed filings.
 * A broken file gives one clear error. A broken row is skipped and reported; the rest still loads.
 */

const FORMS: Record<string, FormType> = {
  incorporation: 'incorporation',
  accounts: 'accounts',
  'annual return': 'annual-return',
  'share allotment': 'share-allotment',
  'loan registered': 'loan-registered',
  'loan repaid': 'loan-repaid',
  'director joined': 'director-joined',
  'director left': 'director-left',
}

export interface ParsedInput {
  company: string
  note: string | null
  filings: Filing[]
  findings: Finding[]
  rowsInFile: number
}

type Failure = Exclude<EngineResult, { status: 'ok' }>
type ParseOutcome = { ok: true; input: ParsedInput } | { ok: false; result: Failure }

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const text = (v: unknown): string | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : null
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

export function parseInput(input: unknown, today: string): ParseOutcome {
  let data = input
  if (typeof input === 'string') {
    const source = input.replace(/^\uFEFF/, '')
    if (!source.trim()) return empty(null, 'nothing-provided', 'Nothing to read yet', 'Add a filings file to see the company’s story.')
    if (source.length > RULES.maxInputChars) {
      return error('too-large', 'This file is too large', 'Filings for one company should be well under 5 MB. Check that this is a single company’s file.')
    }
    try {
      data = JSON.parse(source)
    } catch {
      return notJson(source)
    }
  }

  if (data === null || data === undefined) return empty(null, 'nothing-provided', 'Nothing to read yet', 'Add a filings file to see the company’s story.')
  if (Array.isArray(data)) data = { filings: data } // a bare list of filings is clear enough to accept
  if (!isRecord(data)) return error('wrong-shape', 'This isn’t a filings file', 'The file should be an object with a company name and a list called “filings”.')

  const company = text(data.company)
  if (data.filings === undefined || data.filings === null) {
    if (Object.keys(data).length === 0) return empty(null, 'nothing-provided', 'This file is empty', 'It is valid JSON, but there is nothing in it.')
    return error('wrong-shape', 'No filings list found', 'The file should have a list called “filings”. We couldn’t find one.')
  }
  if (!Array.isArray(data.filings)) return error('wrong-shape', '“filings” should be a list', 'We found “filings”, but it isn’t a list of forms.')
  if (data.filings.length === 0) return empty(company, 'no-filings', 'No filings yet', 'The file names a company but lists no filings, so there is no story to tell.')

  const parsed = readRows(data.filings, today)
  if (parsed.filings.length === 0) {
    return error('nothing-usable', 'None of these filings could be read', `The file has ${plural(data.filings.length, 'row')}, but none of them says which form it is.`)
  }
  return {
    ok: true,
    input: { company: company ?? 'Unnamed company', note: text(data.note), rowsInFile: data.filings.length, ...parsed },
  }
}

function readRows(rows: unknown[], today: string): Pick<ParsedInput, 'filings' | 'findings'> {
  const filings: Filing[] = []
  const skipped: number[] = []
  const noId: Filing[] = []
  const unknownForm: Filing[] = []
  const oddDates: Array<{ filing: Filing; ambiguous: boolean }> = []
  const badDates: Filing[] = []
  const badYears: Filing[] = []
  const badFigures: Array<{ filing: Filing; field: string; value: unknown }> = []
  const latestYear = Number(today.slice(0, 4)) + 1

  rows.forEach((raw, row) => {
    const formLabel = isRecord(raw) ? text(raw.form) : null
    if (!isRecord(raw) || !formLabel) {
      skipped.push(row + 1)
      return
    }
    const form = Object.hasOwn(FORMS, formLabel.toLowerCase()) ? FORMS[formLabel.toLowerCase()]! : 'other'
    const date = parseDate(raw.filed)
    const id = text(raw.id)
    const problems: Array<{ field: string; value: unknown }> = []

    /** Reads a figure, noting one that was supplied but could not be used. */
    const figure = (field: string, allowNegative = false): number | null => {
      const value = raw[field]
      if (value === undefined || value === null || value === '') return null
      const n = readNumber(value)
      if (n === null || (n < 0 && !allowNegative)) {
        problems.push({ field, value })
        return null
      }
      return n
    }

    const filing: Filing = {
      id: id ?? `row ${row + 1}`,
      row,
      form,
      formLabel,
      filed: date.iso,
      filedRaw: text(raw.filed),
      fy: parseFy(raw.financial_year, RULES.earliestYear, latestYear),
      note: text(raw.note),
      unit: readUnit(raw.unit),
      revenue: figure('revenue'),
      profit: figure('profit', true),
      shareholders: figure('shareholders'),
      shares: figure('shares'),
      amountInr: figure('capital_inr') ?? figure('raised_inr') ?? figure('amount_inr'),
      directors: Array.isArray(raw.directors) ? raw.directors.map(text).filter((n) => n !== null) : [],
      person: text(raw.name),
      lender: text(raw.lender),
      raw,
    }
    filings.push(filing)

    if (form === 'accounts') {
      if (filing.unit === null && (filing.revenue !== null || filing.profit !== null)) problems.push({ field: 'unit', value: raw.unit })
      for (const field of ['revenue', 'profit'] as const) {
        const value = raw[field]
        if (value === undefined || value === null || value === '') problems.push({ field, value })
      }
    }
    for (const p of problems) badFigures.push({ filing, ...p })
    if (!id) noId.push(filing)
    if (form === 'other') unknownForm.push(filing)
    if (date.format === 'unreadable') badDates.push(filing)
    if (date.format === 'other') oddDates.push({ filing, ambiguous: date.ambiguous })
    if ((form === 'accounts' || form === 'annual-return') && !filing.fy) badYears.push(filing)
  })

  const findings: Finding[] = []
  const add = (f: Omit<Finding, 'key' | 'years' | 'evidence'> & Partial<Pick<Finding, 'years' | 'evidence'>>) =>
    findings.push({ key: f.kind, years: [], evidence: [], ...f })
  const ids = (list: Filing[]) => [...new Set(list.map((f) => f.id))]

  if (skipped.length) {
    add({
      kind: 'row-skipped', severity: 'high', handling: 'skipped', filingIds: [],
      title: `${plural(skipped.length, 'row')} could not be read`,
      problem: skipped.length === 1 ? `Row ${skipped[0]} does not say which form it is.` : `Rows ${shortList(skipped.map(String))} do not say which forms they are.`,
      handled: `We skipped ${skipped.length === 1 ? 'it' : 'them'} and used every other row.`,
    })
  }
  if (badYears.length) {
    add({
      kind: 'year-unreadable', severity: 'high', handling: 'left-blank', filingIds: ids(badYears),
      title: 'A filing has no usable financial year',
      problem: `${shortList(ids(badYears))} should name a year such as 2023-24, but ${badYears.length === 1 ? 'it doesn’t' : 'they don’t'}.`,
      handled: 'We left it out of the yearly figures. The filing date alone does not prove which year it covers.',
      evidence: badYears.slice(0, 6).map((f) => ({ label: f.id, value: String(f.raw.financial_year ?? 'blank') })),
    })
  }
  if (badFigures.length) {
    const affected = badFigures.map((b) => b.filing)
    add({
      kind: 'figure-unreadable', severity: 'high', handling: 'left-blank', filingIds: ids(affected),
      years: [...new Set(affected.flatMap((f) => f.fy ?? []))],
      title: 'Some figures are missing or can’t be read',
      problem: `${shortList(ids(affected))} ${ids(affected).length === 1 ? 'has' : 'have'} a figure or unit that is blank, not a number, or impossible.`,
      handled: 'We left those figures blank. We never fill a gap with zero or an estimate.',
      evidence: badFigures.slice(0, 6).map((b) => ({ label: `${b.filing.id} ${b.field}`, value: b.value === undefined || b.value === null || b.value === '' ? 'blank' : String(typeof b.value === 'object' ? JSON.stringify(b.value) : b.value).slice(0, 60) })),
    })
  }
  if (badDates.length) {
    add({
      kind: 'date-unreadable', severity: 'medium', handling: 'left-as-filed', filingIds: ids(badDates),
      title: 'A filing date can’t be read',
      problem: `${shortList(ids(badDates))} ${badDates.length === 1 ? 'has' : 'have'} a blank or impossible filing date.`,
      handled: 'We kept the filing but did not place it on the timeline by date.',
      evidence: badDates.slice(0, 6).map((f) => ({ label: f.id, value: f.filedRaw ?? 'blank' })),
    })
  }
  if (oddDates.length) {
    const list = oddDates.map((o) => o.filing)
    const ambiguous = oddDates.filter((o) => o.ambiguous).map((o) => o.filing)
    add({
      kind: 'date-format', severity: ambiguous.length ? 'medium' : 'low', handling: 'converted', filingIds: ids(list),
      title: 'Dates are written in more than one style',
      problem: `${shortList(ids(list))} ${ids(list).length === 1 ? 'uses' : 'use'} a different date style from the rest of the file.`,
      handled: ambiguous.length
        ? `We read ${shortList(ids(ambiguous))} the Indian way, day first, because the day and month could be swapped.`
        : 'We converted every date to one style. There was only one way to read each of them.',
      evidence: list.slice(0, 6).map((f) => ({ label: f.id, value: `${f.filedRaw} → ${f.filed}` })),
    })
  }
  if (unknownForm.length) {
    add({
      kind: 'form-unknown', severity: 'low', handling: 'left-as-filed', filingIds: ids(unknownForm),
      title: 'A form type we don’t recognise',
      problem: `The file includes ${shortList([...new Set(unknownForm.map((f) => `“${f.formLabel}”`))])}, which we have no specific handling for.`,
      handled: 'We show it on the timeline under its own name and draw no conclusions from it.',
    })
  }
  if (noId.length) {
    add({
      kind: 'row-incomplete', severity: 'low', handling: 'left-as-filed', filingIds: ids(noId),
      title: 'A filing has no number',
      problem: `${plural(noId.length, 'filing')} ${noId.length === 1 ? 'has' : 'have'} no filing number.`,
      handled: 'We refer to it by its row in the file.',
    })
  }
  return { filings, findings }
}

export const yearsText = (years: string[]) => shortList(years.map(fyLabel), 6)

type Code = Failure['problem']['code']
const empty = (company: string | null, code: Code, title: string, detail: string): ParseOutcome =>
  ({ ok: false, result: { status: 'empty', company, problem: { code, title, detail } } })
const error = (code: Code, title: string, detail: string): ParseOutcome =>
  ({ ok: false, result: { status: 'error', problem: { code, title, detail } } })

function excerpt(source: string, line: number) {
  const from = Math.max(1, line - 2)
  return source.split('\n').slice(from - 1, line + 1).map((text, i) => ({
    line: from + i, text: text.length > 120 ? `${text.slice(0, 120)}…` : text, fault: from + i === line,
  }))
}

function notJson(source: string): ParseOutcome {
  const fault = findJsonFault(source)
  const before = fault === null ? null : source.slice(0, fault).split('\n')
  const line = before?.length
  const where = line === undefined ? 'Something in it' : `Something on or just before line ${line}`
  return {
    ok: false,
    result: {
      status: 'error',
      problem: {
        code: 'not-json', title: 'This file isn’t valid JSON',
        detail: `${where} breaks the format. A missing comma, quote or bracket is the usual cause.`,
        ...(before && line ? { line, column: before.at(-1)!.length + 1, excerpt: excerpt(source, line) } : {}),
      },
    },
  }
}
