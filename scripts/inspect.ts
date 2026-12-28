/** Prints what the engine makes of a file: npm run inspect -- path/to/filings.json [--as-filed] */
import { readFileSync } from 'node:fs'
import { buildStory, formatInr } from '../src/engine'

const filed = process.argv.includes('--as-filed')
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'public/data/filings.json'
const result = buildStory(readFileSync(file, 'utf8'), { view: filed ? 'as-filed' : 'adjusted' })
if (result.status !== 'ok') {
  console.log(`${result.status.toUpperCase()}: ${result.problem.title}\n${result.problem.detail}`)
  process.exit(0)
}
const { story } = result
console.log(`\n${story.company}\n${story.headline}\n\n${story.summary.join('\n')}\n`)
for (const y of story.years) {
  console.log(`${y.fy}  ${y.headline}\n         ${y.detail}`)
  for (const e of y.events) console.log(`         - ${e.date} ${e.text}${e.dateDisputed ? '  [date disputed]' : ''}  (${e.filingId})`)
}
console.log(`\nLoans: ${story.loans.map((l) => `${l.lender} ${l.amountInr === null ? '' : formatInr(l.amountInr)} ${l.status}`).join('; ') || 'none'}`)
console.log(`Board: ${story.directors.map((d) => `${d.name}${d.left ? ' (left)' : ''}`).join(', ') || 'none'}`)
console.log(`\n${story.findings.length} findings`)
for (const f of story.findings) {
  console.log(`\n[${f.severity}] ${f.title}  {${f.handling}} ${f.filingIds.join(', ')}\n  ${f.problem}\n  ${f.handled}`)
  for (const e of f.evidence) console.log(`    ${e.label}: ${e.value}`)
}
