# T-1252 — The farm plot scan counts a reserved seed twice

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

A `plant` job reserved its seed with `findItems`, so the first farmer to claim one took the whole stack (a stack of 15 flax seeds: one job held all 15, the other 14 waited `missing_input`, and the stack hopped from tile to tile, one planting at a time, the rest left on each planted tile for the next). With that, the work file's case (15 jobs claimed at once) could not happen, and the count fix alone would change little. So the job now takes one seed unit, split from its stack (`data.inputUnits`, as builds and treatments do), and the fertilizer likewise; and the scan takes off only the `plant` jobs that have not reserved their seed. Farmers now plant side by side.

## Progress

- Fix in `src/systems/plants/producer.ts`; test `test/unit/plants/t1252-plot-seed-scan.test.ts` (each case fails without its half of the fix).
- Golden `iso/creatures-work` re-recorded: the farmer carries one of the two seeds, the other stays where it lay (before: both carried, one left under the farmer).
- Base sweeps at fadace73b: studies on 49778994201, studies off 49779014585.
