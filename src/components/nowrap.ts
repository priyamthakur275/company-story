const SPACE = '\u00a0' // a space that can't end a line
const JOIN = '\u2060' // invisible, and stops a line ending at the hyphen before it

/** Keeps "FY 2017-18" and "₹96.4 lakh" from splitting across two lines. */
export const nowrap = (text: string) =>
  text
    .replace(/FY (?=\d)/g, `FY${SPACE}`)
    .replace(/(\d{4}-)(?=\d{2}\b)/g, `$1${JOIN}`)
    .replace(/(\d) (?=(lakhs?|crores?|times)\b)/g, `$1${SPACE}`)
