# A company's story

Companies file forms every year, and the raw list is hard to read. This page turns one company's filings into a story a business owner can follow in a minute, and shows every problem in the data beside what was done about it.

**Live page: https://company-story.onrender.com**

The sample company, Tarangini Packaging Private Limited, and all its figures are made up. They come with the brief.

## What the page shows

- **The story**: a headline, three short paragraphs and the key figures.
- **Revenue and profit by year**: pick a year to read what happened. A year with no accounts stays an empty, labelled gap.
- **Problems in the data**: what was wrong, what was done, the filing numbers and the filed values.
- **Year by year**: every filing in order, with filters.
- **Directors, owners and loans.**
- **Adjusted / As filed**: one switch that shows the figures with or without our unit correction, across the whole page.
- **Open another file**: upload, drop or paste any file in the same format. Files are read in the browser and never uploaded. Five test files are one click away: empty, no filings, broken JSON, damaged rows and a 40-year history.

## Problems found in the sample file

| Problem | Filings | What we did |
|---|---|---|
| 2023-24 says lakhs, but the figures only fit in crores | S1239 | Shown as ₹8.91 crore and marked. *As filed* keeps the original |
| Loan marked repaid 204 days before it was registered | S1102, S1190 | Kept both dates, marked the repayment as in doubt, and gave a lead to check |
| No accounts for 2020-21 | none | Left a gap. No estimate, and no one-year growth across it |
| 2021-22 accounts filed twice, the second marked revised | S1166, S1171 | Used the revised version, kept the first on record |
| Figures in rupees, lakhs and crores | all accounts | Converted everything to rupees |
| The same filing listed twice | S1081 | Counted once |
| Annual returns for only 3 of 9 years | none | Showed shareholders only for years with a return |
| Two date styles | S1081 | Converted to one |
| Filings not in date order | S1129, S1190 | Sorted by date |

The engine also handles problems this file doesn't have: broken JSON, unreadable rows, dates, years and figures, a wrong unit in the first or last year (flagged, never changed), reused filing numbers, unknown forms, repayments with no loan, director changes that don't add up, impossible dates, and profit above revenue.

No rule mentions this company. A test renames everything, shifts every year and expects the same findings.

## How it works

```
file text → read and check → drop repeats → pick each year's accounts → check units → cross-check → write the story → page
```

`src/engine` is plain TypeScript with no React. It takes any input and returns a story, or a clear explanation of why it can't.

| File | What it does |
|---|---|
| `parse.ts`, `json.ts`, `dates.ts`, `money.ts` | Check the shape, read dates and numbers, report broken rows |
| `duplicates.ts` | Count exact repeats once |
| `accounts.ts` | Convert to rupees and pick the current version for each year |
| `units.ts` | Find years labelled with the wrong unit |
| `checks.ts` | Missing years, loans, directors, filing order, impossible dates |
| `story.ts` | Write the headline, summary and yearly text |
| `rules.ts` | Every threshold, with its reason |
| `index.ts` | Run the steps in order |

`src/components` is the page. It lays out what the engine returns. `src/samples.ts` holds the test files.

*Adjusted* and *As filed* are an option on the engine, not on the chart. Switching rebuilds the whole story, so the text, figures, chart and table can't disagree.

Every push to GitHub runs the tests, the type check and the build.

More detail: [engine rules](docs/ENGINE.md) and [page decisions](docs/PAGE.md).

## Run it

Needs Node 22.12 or later.

```
npm install
npm run dev        # open the address it prints
npm test           # engine and page tests
npm run build      # type check and production build, into dist/
npm run inspect    # print the story and problems in the terminal
```

To inspect another file: `npm run inspect -- path/to/file.json`, with `--as-filed` if you want.

## Deploy

It builds to static files, so it needs no server or keys.

- **Render** (the live page): a static site with build command `npm ci && npm run build`, publish folder `dist` and `NODE_VERSION` set to 22. Each push to `main` updates it.
- **Vercel**: import the repository and press Deploy. Vercel detects Vite by itself.
- **GitHub Pages**: in Settings, Pages, set the source to GitHub Actions. Then open the Actions tab and run "Deploy to GitHub Pages".
- **Netlify**: build command `npm run build`, publish folder `dist`.

## Limits

- It reads the file it is given and does not check anything with MCA. The loan date is a lead to verify, not a correction.
- It does not judge late filing. Deadlines were extended in some years, and doing it properly needs a table of those extensions.
- Dates are when a form was filed. The event itself may be earlier.
- A repayment is matched to a loan only when lender and amount are the same.

## AI chats

The conversations behind this project are in [ai-chats](ai-chats).
