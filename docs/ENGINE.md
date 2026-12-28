# Engine rules

Three principles:

1. **Filed values are never overwritten.** Each year keeps the reported figure, the converted figure and the figure shown.
2. **Change a figure only with strong evidence. Otherwise flag it and leave it.**
3. **Nothing is written for one company.** Tests rename everything and shift every year by eight, and must get the same findings.

## What is checked

| Problem | How it is found | What happens |
|---|---|---|
| Wrong unit label | See below | Shown in the likely unit, marked, and can be switched back |
| Impossible loan dates | Repayment dated before the loan, same lender and amount | Both dates kept, repayment date marked unreliable |
| Missing years | Any year between incorporation and the last accounts | Gap in the chart, no estimate, no one-year growth |
| Revised accounts | More than one set for a year | "Revised" wins, then the latest. The earlier figures are kept |
| Mixed units | More than one unit in use | Converted to whole rupees |
| Repeated filing | Same contents after dates are read | Counted once |
| Mixed date styles | Not `yyyy-mm-dd` | Converted. If day and month could be swapped, read day first and say so |
| Missing annual returns | Years without one | Shareholder count shown only where it was filed |
| Out of date order | Row order, and filing numbers against dates | Sorted by date |

It also handles problems this file doesn't have: unreadable rows, dates, years and figures, reused filing numbers, unknown forms, repayments with no loan, director changes that don't add up, impossible dates, and profit above revenue.

## Wrong unit labels

1. Split the years wherever revenue moves 20 times or more.
2. A run with a cliff on both sides, in opposite directions, is a suspect.
3. Try the other units. A fit must land within 5 times of both neighbours.
4. Check profit margin. A wrong label scales revenue and profit together, so margin survives. In a real 99% collapse it wouldn't.
5. Adjust only if all of this holds and the suspect years are the minority.

For the sample: margins are 8.5%, **8.6%**, 9.1%, so 2023-24 is read as crores.

The first and last years have a neighbour on one side only, so they are flagged but never adjusted.

## Decisions worth knowing

- **The `filed` date is when a form was filed**, not when the event happened. The text says "marked repaid" and "registered" for that reason.
- **Growth starts from the first full year.** The company was formed in July 2016, so 2016-17 is a part year. Growth from it would be 61 times; from 2017-18 it is about 12 times.
- **The loan date is not corrected.** The filing number points to 30 June 2023. That is given as a lead to check, not a fix.
- **Where the file ends is not a problem.** It is shown as coverage beside the headline. An earlier version compared the last year with today's date, which made the number of problems change with the calendar. Today's date is now used only to spot filing dates in the future.
- **Late filing is not flagged.** The 2019-20 accounts were filed in January 2021, which looks late. But the deadline to hold that year's AGM was extended to 31 December 2020, and accounts are due 30 days after the AGM. Judging lateness properly needs a table of yearly extensions, so the engine doesn't try.

## Limits

- Unit checks need revenue above zero.
- Part repayments of a loan are listed separately. A repayment is matched only when lender and amount are the same.
- If half or more of the years are off by the same factor, the engine warns but doesn't choose a side.
