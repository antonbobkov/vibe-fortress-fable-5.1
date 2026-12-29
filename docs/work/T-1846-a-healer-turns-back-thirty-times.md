# T-1846 A healer turns back from the same patient thirty times in a day

**Source:** the week's sweep, 2026-12-28 ([report](../../reports/audits/2026-12-28-week-sweep.md)): random play of daily life on three seeds: 7104 (day 500, 32 times), 7106 (day 344, 31 times) and 7002 on older code (26 times). `DAYS_SEEDS=7106 DAYS_DAYS=160 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts`; on newer code the days may run otherwise.

With a foe about, a dwarf takes up `stop_bleeding`, lays it down as `threatened`, and takes it up again, about every forty ticks for a day. Whether the patient could have been reached, and what became of it, was not looked at.

## Done when

- It is known what sets the job free again while the foe still stands there, and whether patients die of it.
- A healer either goes through with it or leaves it until the foe has moved.
- A test for the case found.
