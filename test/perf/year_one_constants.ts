/**
 * T-820: `year_one` judged over shifted timelines. measure.yml's `year_one` suite plays the year-one
 * script at each shift (ticks played after the embark, before the opening orders), four to a job,
 * and `year_one_verdict.test.ts` pools them. The shifts are 50 ticks apart, as the sweep's are; the
 * sixteen ended the year with sixteen distinct world hashes on 948b1135.
 */
export const YEAR_ONE_SHIFTS: readonly number[] = Array.from({ length: 16 }, (_, k) => k * 50);

/**
 * The most dwarf deaths a timeline, on average over the pooled shifts: 8 over 16. Measured on
 * 948b1135 (run 46709354794): 1 death in 16 timelines (an infection after badger bites), 0.0625 a
 * timeline; T-815's worst timeline lost 2. At the measured rate unchanged code exceeds 8 in 16 with a
 * chance under one in 10^5, and at five times it (0.3, the rate's upper 95% bound from one death)
 * about one in 13; a cause that kills a dwarf in every timeline is blocked at once.
 */
export const YEAR_ONE_DEATHS_MAX = 0.5;

/**
 * The most dwarf deaths a timeline of any one cause, on average over the pooled shifts: 4 over 16.
 * At the measured rate unchanged code exceeds it about once in 270 verdicts; a cause that kills in
 * every third timeline is blocked more often than not.
 */
export const YEAR_ONE_CAUSE_MAX = 0.25;
