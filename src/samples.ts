/** Test files a visitor can open in one click. Each shows how the page copes with a different kind of input. */

export interface Sample {
  name: string
  hint: string
  text: () => string | Promise<string>
}

export const loadOriginal = async (signal?: AbortSignal): Promise<string> => {
  const response = await fetch(`${import.meta.env.BASE_URL}data/filings.json`, { signal })
  if (!response.ok) throw new Error(`Filings request failed: ${response.status}`)
  return response.text()
}

const json = (value: unknown) => JSON.stringify(value, null, 1)
const fyOf = (start: number) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`

export const SAMPLES: Sample[] = [
  { name: 'Empty file', hint: 'Nothing in it at all', text: () => '' },
  { name: 'No filings yet', hint: 'A company name and an empty list', text: () => json({ company: 'Navodaya Textiles Private Limited', filings: [] }) },
  {
    name: 'Broken JSON', hint: 'The original with one comma missing',
    text: async () => (await loadOriginal()).replace('"form": "Accounts",', '"form": "Accounts"'),
  },
  { name: 'Damaged rows', hint: 'Bad dates, figures, units and missing fields', text: () => json(damaged()) },
  { name: 'Very long', hint: '40 years, nearly 500 filings, long names', text: () => json(veryLong()) },
]

function damaged() {
  const accounts = (id: string, start: number, revenue: unknown, profit: unknown, more = {}) =>
    ({ id, form: 'Accounts', filed: `${start + 1}-10-20`, financial_year: fyOf(start), unit: 'lakhs', revenue, profit, ...more })
  return {
    note: 'Made up to test how the page handles bad rows.',
    company: 'Himgiri Tools LLP',
    filings: [
      { id: 'D01', form: 'Incorporation', filed: '2017-05-02', financial_year: null, directors: ['Nisha Rawat', 'Kabir Sethi'], capital_inr: 200000 },
      accounts('D02', 2017, '48.5', 3.2),
      accounts('D03', 2018, 'not available', 4.1),
      accounts('D04', 2019, 71.9, 5.6, { unit: 'dollars' }),
      accounts('D05', 2020, 84.2, 6.9, { filed: '31/02/2021' }),
      accounts('D06', 2021, -97.4, 8.3),
      accounts('D07', 2022, 118.6, 10.4, { financial_year: '2022-24' }),
      accounts('D08', 2023, 131, 12.2, { filed: '05/06/2024' }),
      { id: 'D09', form: 'Loan repaid', filed: '2022-08-10', lender: 'Example Bank', amount_inr: 900000 },
      { id: 'D10', form: 'Director left', filed: '2022-03-01', name: 'Tara Bose' },
      { id: 'D11', form: 'Auditor resigned', filed: '2023-01-15' },
      { id: 'D12', filed: '2023-02-01' },
      { form: 'Share allotment', filed: '2099-01-01', shares: 500, raised_inr: 50000 },
      null,
      'a stray line of text',
    ],
  }
}

function veryLong() {
  const first = ['Anasuya', 'Bhaskar', 'Chandrashekhar', 'Devika', 'Eshwar', 'Gayatri', 'Harinarayan', 'Indrani', 'Jayalakshmi', 'Venkatanarasimharaju']
  const last = ['Subramaniam', 'Mukhopadhyay', 'Deshpande', 'Krishnamurthy', 'Bhattacharya', 'Ranganathan', 'Vaidyanathan', 'Choudhary']
  const person = (n: number) => `${first[n % first.length]} ${last[(n * 3) % last.length]} ${String.fromCharCode(65 + (n % 26))}`
  const filings: Array<Record<string, unknown> & { filed: string }> = []
  const add = (row: Record<string, unknown> & { filed: string }) => filings.push({ financial_year: null, ...row })

  add({ form: 'Incorporation', filed: '1985-06-14', directors: [person(0), person(1), person(2)], capital_inr: 500000 })
  let revenue = 90
  for (let y = 1985; y < 2025; y++) {
    const dip = y % 9 === 0
    revenue *= dip ? 0.88 : 1.11
    const mislabelled = y === 2004
    for (let k = 0; k < 5 && y > 1985; k++) {
      const n = (y - 1986) * 5 + k + 3
      add({ form: 'Director joined', filed: `${y}-0${5 + k}-11`, name: person(n) })
      add({ form: 'Director left', filed: `${y}-0${5 + k}-11`, name: person(n - 3) })
    }
    if (y % 3 === 0) add({ form: 'Loan registered', filed: `${y}-11-05`, lender: `Example Industrial Development and Co-operative Finance Bank, Branch ${y - 1984}`, amount_inr: (y - 1980) * 1e6 })
    if (y % 4 === 0) add({ form: 'Share allotment', filed: `${y}-12-09`, shares: 1000 + y, raised_inr: (y - 1970) * 1e5 })
    if (y === 1998) continue // one missing year
    add({
      form: 'Accounts', filed: `${y + 1}-10-24`, financial_year: fyOf(y), unit: 'lakhs',
      revenue: Number((mislabelled ? revenue / 100 : revenue).toFixed(2)),
      profit: Number(((dip ? -0.04 : 0.07 + (y % 5) / 100) * (mislabelled ? revenue / 100 : revenue)).toFixed(2)),
    })
    add({ form: 'Annual return', filed: `${y + 1}-11-22`, financial_year: fyOf(y), shareholders: 3 + Math.floor((y - 1985) / 2) })
  }
  return {
    note: 'Made up to test a very long history.',
    company: 'Shree Venkateshwara Integrated Agricultural Implements and Precision Engineering Components Manufacturing (Coimbatore) Private Limited',
    filings: filings.sort((a, b) => a.filed.localeCompare(b.filed)).map((f, i) => ({ id: `V${String(i + 1).padStart(4, '0')}`, ...f })),
  }
}
