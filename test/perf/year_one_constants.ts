/**
 * T-820: `year_one` judged over shifted timelines. measure.yml's `year_one` suite plays the year-one
 * script at each shift (ticks played after the embark, before the opening orders), four to a job,
 * and `year_one_verdict.test.ts` pools them. The shifts are 50 ticks apart, as the sweep's are.
 */
export const YEAR_ONE_SHIFTS: readonly number[] = Array.from({ length: 16 }, (_, k) => k * 50);

/** The most dwarf deaths a timeline, on average over the pooled shifts. */
export const YEAR_ONE_DEATHS_MAX = 0.5;

/** The most dwarf deaths a timeline of any one cause, on average over the pooled shifts. */
export const YEAR_ONE_CAUSE_MAX = 0.25;
