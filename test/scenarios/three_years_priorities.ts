// Apart from the scripts, which import one another in a circle: `three_years_mason.ts` and `three_years_cistern.ts` read
// it while they load, and from a module of the circle they would read nothing when another of its modules is loaded first.

/**
 * F-17g: routine production, hauling, mining and smoothing run at the default priority, so a
 * want-level need interrupts them (`10` lets only a job of priority <= NEED_DEFER_PRIORITY defer one).
 */
export const ROUTINE = 5;
