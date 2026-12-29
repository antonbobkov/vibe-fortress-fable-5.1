# T-1845 A haul goes to a dwarf who is shut in beside the holder, again and again

**Source:** the week's sweep, 2026-12-28 ([report](../../reports/audits/2026-12-28-week-sweep.md)): random play, seed 7017, day 398 (`DAYS_SEEDS=7017 DAYS_DAYS=66 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts`), and seed 7006 on older code.

A haul to a building that holds items (`data.holder`, 13 § Buildings that want items) has the holder for its anchor. A dwarf who is shut in beside the holder can walk to the anchor, so the board (`JobBoard.assignOne`, 11 § Assignment) gives him the haul. He cannot walk to the thing: `claim` finds no input, and the job is blocked with `missing_input`. A few ticks later it is tried again, and he is the nearest again: 64 times in a day.

What it costs a player is not measured. While he is shut in, the goods may wait although others could bring them.

## Done when

- A haul is offered only to a worker who can walk to the thing as well as to the holder, at no more cost for the search than today.
- A test: one dwarf shut in beside a compost heap, one outside with the refuse: the second takes the haul the first time.
