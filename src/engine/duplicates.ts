import { groupBy } from './text'
import type { Filing, Finding } from './types'

/** Step 2. Counts an exact repeat once. Runs after dates are parsed, or 29/10/2019 and 2019-10-29 would look different. */
export function removeDuplicates(filings: Filing[]): { filings: Filing[]; findings: Finding[] } {
  const kept = new Map<string, Filing>()
  const repeats = new Map<string, Filing[]>()
  for (const filing of filings) {
    const print = fingerprint(filing)
    if (kept.has(print)) repeats.set(print, [...(repeats.get(print) ?? []), filing])
    else kept.set(print, filing)
  }

  const findings: Finding[] = []
  for (const [print, extra] of repeats) {
    const first = kept.get(print)!
    const all = [first, ...extra]
    const styles = new Set(all.map((f) => f.filedRaw)).size
    findings.push({
      key: `duplicate:${first.id}`, kind: 'duplicate', severity: 'medium', handling: 'merged',
      title: `${first.id} appears ${all.length === 2 ? 'twice' : `${all.length} times`}`,
      problem: `The same ${first.formLabel.toLowerCase()} filing is listed ${all.length === 2 ? 'twice' : `${all.length} times`} with identical contents${styles > 1 ? ', only with the date written differently' : ''}.`,
      handled: 'We counted it once.',
      filingIds: [first.id], years: first.fy ? [first.fy] : [],
      evidence: all.slice(0, 4).map((f) => ({ label: `Row ${f.row + 1}`, value: f.filedRaw ?? 'no date' })),
    })
  }

  const byId = groupBy(kept.values(), (f) => f.id)
  for (const [id, same] of byId) {
    if (same.length < 2) continue
    findings.push({
      key: `id-reused:${id}`, kind: 'id-reused', severity: 'medium', handling: 'left-as-filed',
      title: `${id} is used for different filings`,
      problem: `${same.length} filings share this number, but their contents differ, so they are not simple repeats.`,
      handled: 'We kept all of them and did not guess which one is right.',
      filingIds: [id], years: [...new Set(same.flatMap((f) => f.fy ?? []))],
      evidence: same.slice(0, 4).map((f) => ({ label: `Row ${f.row + 1}`, value: `${f.formLabel}, ${f.filedRaw ?? 'no date'}` })),
    })
  }
  return { filings: [...kept.values()], findings }
}

/** All of the row's contents, with the date in one style and keys in a fixed order. A row without its own number never matches. */
function fingerprint(f: Filing): string {
  const entries = Object.entries({ ...f.raw, filed: f.filed ?? f.filedRaw }).sort(([a], [b]) => (a < b ? -1 : 1))
  return JSON.stringify(f.raw.id === undefined || f.raw.id === null ? [f.row, entries] : entries)
}
