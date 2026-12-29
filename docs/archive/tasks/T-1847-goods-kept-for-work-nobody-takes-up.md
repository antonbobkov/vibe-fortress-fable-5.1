# T-1847 Goods lie kept for work that nobody takes up

**Closed:** 2026-12-28.

**Source:** the week's sweep, 2026-12-28 ([report](../../../reports/audits/2026-12-28-week-sweep.md)): random play of daily life, seeds 7104 (day 477), 7105 (day 567) and 7017 on older code. `DAYS_SEEDS=7104-7105 DAYS_DAYS=160 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts`.

Once goods are brought to a job they stay reserved for it (11 § Job steps, F-17b), with no end to it when the job goes back to open and nobody takes it up:

- Three granite blocks were asked for, one was brought, and then no dwarf had masonry left: the block was kept five days and more.
- An iron bar and bone ash lay at a smelter thirteen days, for a steel order that some could do but nobody took up.

No other job may use them meanwhile. How often a player meets this is not known: the random player turns labors off far more than a person does.

## Done when

- Either goods kept for open work go free after some days in which nobody took it up, or the game says that the work holds them.
- A test for the case chosen, and 11 says so.

## Found and done

- They go free after `GOODS_KEPT_DAYS` (3) mornings in a row (11 § Job steps, *Goods kept for work*), three to four days after the last claim. Not from work that waits for its next material, for a foe or a danger to go, nor under a `hearth` alert.
