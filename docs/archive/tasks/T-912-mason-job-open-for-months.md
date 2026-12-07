# T-912 — The mason's memorial slab job stands open, untaken, for 156 days on `three-years-p4-2`

**Closed:** 2026-12-07, in 3305b1c8.

**Source:** [T-902's work file](T-902-mason-stone-out-of-reach.md), the change's six-year probe with `T902_STONE` (run 47691448267, `d76b9ab5` on master `af1d7cb4`) · **Size:** S · **Needs:** — · **Status:** done (branch `t912-slab-job`)

## Why

On `three-years-p4-2` at peril 4 the mason's workshop held one job, `make_memorial_slab`, `open` (neither claimed nor blocked), at every daily look from day 370 to day 526. Over those days:

- the stone within the mason's reach went from 16 to none by day 400, as the craftdwarf's stone crafts took it;
- the workshop never said it was blocked;
- on day 526 the job went, and the workshop said `out_of_reach`.

While the workshop holds a job, 12 § Operation starts no other order. A job that nobody holds is given up only for a runnable order ahead of it (`yieldToOrderAhead`) or once it is `blocked` (`dropUnrunnableJob`). So the mason made nothing for five months. T-902's starved test reads the workshop's blocked reason, so it saw nothing until day 526.

The cause is not traced. Since T-567 the workshop's job is held for its assigned worker, the builder (`keepMasonAtWork`). If the builder is in the squad, a patient, or away from his labor, nobody takes the job. The job's slab may also name a dwarf who has since been buried (the script removes such orders, but not their job).

## What to do

- Trace the workshop's assigned worker and what he did on days 370 to 526: `T873_WINDOW=370-526`, `T873_ALL=1`, plus the job's `assignedWorker`. Then fix the script (a mason who is not at the workshop gives it up, as T-567 meant) or the rule (12: a job nobody can take is let go).
- If it is the script, T-902's starved test may also read "a job held open for days with no stone in reach".

## What the trace found

Traced with the six-year probe's new `T912_MASON=<from>-<to>`. Once a day it logs a line with:
- the mason's workshop: its worker, its orders, and its job (state, priority, age, holder, inputs);
- the builder: his labors, his behavior, squad, patient, and his own job;
- the open jobs he could take that rank ahead of or level with the workshop's job;
- what he did at each sample of the day before.

Run 47725578098, days 360 to 530, at master `44102889`. On master the timeline has moved since T-902: the fortress falls to a siege in Year 4.

- **The slab is a crafts job, and it was held for a worker without crafts.**
  - `make_memorial_slab` is the mason's one recipe not of masonry: it is engraving, whose labor is `crafts`.
  - Since T-567 the mason's assigned worker is the script's builder, dedicated to masonry, construction and smelting.
  - 12 made every job of the workshop for its assigned worker (`assignedWorker` in the job's data), whatever its labor. 11's eligibility turned the job down for everyone else, and down for the builder for want of crafts.
  - It never blocked `no_worker`: that reason is for a labor no dwarf has, and the fortress had crafts workers.
- **On master's timeline the same.** From day 395 the slab job (11549) stood open, raised to priority 3 by the script.
  - Meanwhile the builder hauled at priorities 5 and 6, and no job ranked ahead of the slab for him.
  - The trace's count of jobs he could take left the slab out: no labor.
  - It went on day 413, when its order went (the dwarf it named was buried). The next one (12508) stood open the same way until the builder died on day 420.
  - From then the workshop had no worker, and the slab jobs were taken by crafts workers (day 455).
  - The mason's coffin, block, door, table and chair orders waited behind it, with 7 to 17 stones in reach.
- **In T-902's timeline**, the 156 days from day 370 were this job, held for the builder while he lived. T-902's starved test saw no `missing_input` or `out_of_reach` from a workshop holding an open job. Once the stone was gone that blinded it too, but the cause was the hold, not the stone.
- **No rule did other than its spec, but the spec left a workshop stuck forever on a job nobody can take.** 12 said "The assigned job still checks the specific recipe's labor", and nothing let such a job go:
  - `yieldToOrderAhead` gives it up only for a runnable order ahead;
  - `dropUnrunnableJob` gives it up only once it is blocked.
- **No shared cause with T-911.** Digs carry no assigned worker; a dig open for months is 11's strict priority or its reach, not this.

## Decisions made in the work

- **A rule change, in 12 § Operation (T-912).** The assigned worker holds the workshop's jobs of the labors he has enabled when the job is made.
  - A job of a recipe whose labor he lacks is open to every worker with that labor, as at a workshop with no assigned worker. The slab at a mason's whose worker has masonry is one.
  - A current job held for him that he can no longer take is cancelled (`JobCancelled { reason: 'no_labor' }`), before step 1's other checks, and made again in the same tick. That is a job whose labor was turned off since it was made, unclaimed, with no progress and nothing delivered.
  - `operate.ts`: `holderFor` and `dropHeldForLabor`. The assigned worker's scoring bonus (`workshopWorker`) is unchanged.
- **Not the other rule.** The other way was to count such an order not runnable and skip it, with a new reason. Then the slabs would wait for good while the builder lives, and the script would have to unassign him for each slab. A player who puts a stoneworker on the mason's means "this dwarf cuts the stone", not "nobody engraves the dead".
- **No script change.** T-902's starved test needs nothing more: the workshop no longer holds a job nobody can take, so it reports its waits again.
- **No fun feature**: the dead's slab is engraved at the mason's bench by a crafts worker, which is what a player expects.
- **Filed**: [T-914](../../work/T-914-p4-2-falls-in-year-4.md). On master `44102889` the p4-2 six-year probe loses 50 dwarves in Year 4 to a siege of 38, with powder and sappers, and ends empty. T-902 measured 10 deaths and 39 living there on `af1d7cb4`. The base and the change fall alike.

## Measurements

At `e49b95ad` (branch `t912-slab-job`) against its base `t912-base` at master `44102889`.

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `44102889` (47725661329) | 0 / 17 | 3 / 21 | 4 / 31 | 50 / 2 | 2 / 0 | 0 / 0 |
  | Change `e49b95ad` (47750739818) | 0 / 17 | 3 / 21 | 4 / 31 | 48 / 4 | 15 / 0 | 0 / 0 |

  - Both fall to the Year 4 siege (the filed follow-up).
  - On the change no slab job is held for the builder: the mason's jobs from day 360 are blocks and coffins taken by him, and from day 421 slabs taken by crafts workers.
- **Paired sweep**: change 47750730504 against base 47725655298: **pass**.
  - Deaths 122.25 → 118.25, **−4** (± 7.89, −0.51 noises).
  - Living 1091.5 → 1107.5, **+16** (± 13.67, +1.17 noises).
  - Deaths rose in 12 seed-shifts and fell in 7 (+1.15 noises).
  - 25 of 80 timelines moved (2 at peril 0, 10 at peril 2, 13 at peril 4).
  - Largest movers: `p4-2` shift 100 (−26 deaths, 0 → 40 living), `p4-4` shift 150 (−12, 0 → 31), `p4-4` shift 50 (+6, 17 → 2), `p2-7` shift 50 (+5), `p4-3` shift 50 (+5).
  - No seed job failed.
- **Defence**, 8 seeds: base 47725658403 and change 47750733127 both turned back **6.75 of 8**; both pass. Only `defence-year-5` at cadences 45 and 50 moved, in its living at the end; no raid's ending changed.
- **Instrument** (run 47750736254): pass.
- **CI** (run 47750742814 at `e49b95ad`): pass.
- **Trace**: 47725578098 (master's timeline, `T912_MASON=360-530 T902_STONE=360-530`).
- **Local**:
  - typecheck, lint and docs:check pass.
  - vitest `t912-held-for-labor`, `workshops/*`, `jobs/jobs`, `t186-rules`, `t524-release-specialists`, `t567-fixture-hands`, `t578-smith-at-forge`, `t902-mason-stone`, `t582-burial`, `buildings/burial` and the three UI tests that read a workshop's worker pass.
  - The new test fails without the change: the job is held for the crafts-only worker, the block is never cut, and no `no_labor` cancel comes.
