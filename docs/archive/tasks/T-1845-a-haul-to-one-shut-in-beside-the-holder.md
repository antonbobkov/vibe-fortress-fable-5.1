# T-1845 A haul goes to a dwarf who is shut in beside the holder, again and again

**Closed:** 2026-12-28.

**Source:** the week's sweep, 2026-12-28 ([report](../../../reports/audits/2026-12-28-week-sweep.md)): random play, seed 7017, day 398 (`DAYS_SEEDS=7017 DAYS_DAYS=66 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts`), and seed 7006 on older code.

A haul to a building that holds items (`data.holder`, 13 § Buildings that want items) has the holder for its anchor. A dwarf who is shut in beside the holder can walk to the anchor, so the board (`JobBoard.assignOne`, 11 § Assignment) gives him the haul. He cannot walk to the thing: `claim` finds no input, and the job is blocked with `missing_input`. A few ticks later it is tried again, and he is the nearest again: 64 times in a day.

What it costs a player is not measured. While he is shut in, the goods may wait although others could bring them.

## Done when

- A haul is offered only to a worker who can walk to the thing as well as to the holder, at no more cost for the search than today.
- A test: one dwarf shut in beside a compost heap, one outside with the refuse: the second takes the haul the first time.

## Found and done

- It holds for any job that names its input (a haul to a stockpile, a burial), not only for a holder's: 11 § Assignment step 1.
- Cost: asked last, of a job the worker would take. Asked inside `eligible` it took 0.3 microseconds more for each of 300 open hauls and 40 workers (0.9 to 1.2); asked last, 0.9 to 1.0 against 0.85 to 0.95 before, within the noise; the pass that groups the open jobs once a tick 0.58 ms against 0.57.
- The same in another coat, found by the random halls (seed 7006, day 390, 39 times in a day): a mechanism for a lever wanted at a door, claimed from a side where there is none. A job worked from both sides of what parts them opens only to those who would find what it wants (11 § Blocking and retry, *To whom it opens*).
