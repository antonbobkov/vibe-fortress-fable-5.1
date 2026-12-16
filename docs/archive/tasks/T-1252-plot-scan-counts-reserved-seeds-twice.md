# T-1252 — The farm plot scan counts a reserved seed twice

**Closed:** 2026-12-16, in f84e4727e.

**Source:** T-1251 (play-test 15, `reports/audits/2026-12-15-playtest-15.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

The hourly plot scan (`plantJobs` in `src/systems/plants/producer.ts`) starts from `items.countAvailable(seedFilter)`, which leaves out reserved seeds, and then takes one off for every `plant` job the plot already has (`sink.exists(key)` → `available -= 1`). A `plant` job reserves its seed when a farmer claims it (`reserveInputs`, 11), not when it is made. So the seed of a claimed job is taken off twice: once by `countAvailable`, once by the job.

Example: a plot of 21 tiles with 15 seeds gets 15 jobs in the first hour. Ten more seeds arrive. Once the 15 jobs are claimed, the next scan counts 10 available, takes 15 off for the jobs, and finds −5: no new job, and `PlotNeedsSeeds` fires for the 6 tiles left, while 10 free seeds lie in the stockpile. The plot is planted only as the claimed jobs finish.

The fertilizer count beside it already does this right: it takes off only the jobs "that have not reserved theirs yet" (`fertilizer()`).

## What to do

- Take off only the `plant` jobs whose seed input has not reserved its seed yet (`job.inputs[0].reserved.length === 0`), as `fertilizer()` does.
- This moves the simulation (more plant jobs, sooner, where seeds come in after the first scan): judge it by its paired seed-shifts.

## Spec

- `docs/02-systems/07-plants-and-farming.md` § Farm plots: the seed counted for each tile is one not reserved and not promised to another `plant` job.

## Tests

- A unit test: a plot of 21 tiles, 15 seeds, jobs made and claimed (a farmer reserves the seeds), then 10 more seeds: the next scan makes the jobs for the 6 tiles and no `PlotNeedsSeeds`.

## Decision

A `plant` job reserves its seed with `findItems`, which takes a whole item: the first farmer to claim one reserves the whole stack it finds, carries it to the tile, sows one seed and leaves the rest there, free, where the next job's search finds it first. So one stack sows a plot tile by tile ("sowing from the bag"), and `countAvailable` drops by the whole stack when one job claims it, not by one seed. The scan therefore takes off only the `plant` jobs that have not reserved their seed (as `fertilizer()` does), and counts back the rest of any stack a job holds (its units less the one it sows). With single seeds this is the work file's rule; with a stack held it is what the stack will still sow.

Tried first and dropped: a `plant` job taking one seed split from its stack (`data.inputUnits`), so that farmers plant side by side. A lone farmer then walks back to the stockpile for every seed: on `pl_cave_cycle` one novice farmer took 1.3 days to sow 10 seeds where the bag takes under one (about 115 ticks a seed against 45), `t489-forbidden-stand`'s farmer needed more than its six hours, and `defence_year` parted far enough to lose a dwarf on day 31 (killed with no killer, outdoors). That is a change of the farming pace, not of the count, so it is left to `docs/work/T-1257-plant-job-one-seed.md` for the owner's call; the bag is logged in `docs/fun-features.md`.

## Progress

- Fix in `src/systems/plants/producer.ts`; test `test/unit/plants/t1252-plot-seed-scan.test.ts`: single seeds (fails on the old count), a held stack plus 10 new seeds (fails on the old count and on the work file's rule alone), and no farmer (no more jobs than seeds).
- Base sweeps at fadace73b: studies on 49778994201, studies off 49779014585. The sweeps of the dropped one-seed version (49780461491, 49780477451) were cancelled.
- CI 49789993049 at de94e091: green, e2e 64 passed; no golden or world hash moved (the hashed `flat-test` runs draw no plot).
- Paired sweeps at de94e091, all 80 seed-shifts moved in each. Studies on 49790006199 against 49778994201: verdict pass, paired pass; deaths 119.25 → 118.25 (−1, −0.08 noises), living 1229 → 1228.75 (−0.25), deaths rose in 25 seed-shifts and fell in 26. Studies off 49790018565 against 49779014585: verdict pass, paired pass; deaths 108 → 97.75 (−10.25, −0.8 noises), living 1313 → 1332 (+19, +0.52 noises), 23 rose, 31 fell. Nothing at 1.5 noises in either.
