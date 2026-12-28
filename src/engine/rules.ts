/** Every threshold the engine uses, in one place, with the reason for each value. */
export const RULES = {
  /**
   * A year-to-year revenue change this large (either way) is treated as a cliff worth checking.
   * It follows from plausibleRatio: the smallest unit mistake is 100 times, and 100 / 5 = 20.
   */
  cliffRatio: 20,
  /** After trying another unit, the year must land within this ratio of its neighbours to count as a fit. */
  plausibleRatio: 5,
  /** Changing a unit label cannot change profit margin, so margin should sit within this distance (0.10 = 10 points) of the neighbours'. */
  marginTolerance: 0.1,
  /** Revenue change under this percentage is described as steady. */
  steadyPct: 5,
  /** Private companies need at least two directors (Companies Act 2013, s.149). */
  minDirectors: 2,
  earliestYear: 1900,
  /** No Indian company files a number this long. Larger ones are typing errors and would overflow. */
  maxFigure: 1e15,
  maxInputChars: 5_000_000,
} as const
