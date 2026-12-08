# T-911 — The three-year script's dig designations stand open for most of a year

**Closed:** 2026-12-07, in 91540904.

**Source:** [T-902's work file](T-902-mason-stone-out-of-reach.md), the `T902_STONE` trace of `three-years-p4-2` at peril 4 (run 47607296322, master `78ee8b71` with the trace) · **Size:** M · **Needs:** — · **Status:** done (branch `t911-open-digs`)

## Why

T-902 traced the raw stone of `three-years-p4-2`. The open `dig` jobs were counted at each day's start, by priority, level and age. The counts:

- **Open digs nobody takes.** From day 200 to day 700 there were 70 to 97 open `dig` jobs, all at the script's routine priority (5), and 300 to 540 more `blocked: unreachable`. On day 330 the open ones were these, by level relative to the surface: 25 on level −6 aged 270 days, 5 on level −7 aged 270 days, and the rest 90 to 300 days old. Thirteen dwarves had the mining labor.
- **New stone fell away.** New raw stone (`ItemCreated`) came to 199 units in days 180 to 210, then 21, 28, 9, 7, 5, 3, 0 and 8 a month to day 450. The open drifts were never dug.
- **The stone ran out.** This is what starved the mason. T-902 works round it with a quarry beside the mason, dug a step ahead of routine work, but the drifts the script asked for still stand: the ore, flux, gem and coal drifts of `mine()` among them, judging by their levels.

The trace did not find out why the jobs stay open:

- the miners may be at routine work of the same priority nearer to hand (11 never ages a job);
- they may have no pick;
- or each job's tile may be one no miner can stand beside, though it reads `open`, not `blocked`.

## What to do

- Trace a sample of the oldest open dig jobs on `three-years-p4-2`: their tiles and designations, whether a walker can stand beside them, and what each miner does with them in reach (11 § Assignment). Also check whether the miners hold picks.
- Then fix the rule or the script: raise the drifts that have waited (as `raiseWaitingWork` does for workshop jobs), or drop the designations that can no longer be worked.
- Measure with a paired sweep.

## What the trace found

Traced with the six-year probe's new `T911_DIGS=<from>-<to>` (every `T911_EVERY` days). Each line has:
- each open `dig` job's verdict: no tile beside it to stand on, no miner in its walker region, every miner in reach leaving it for want of a pick, or `ok`;
- the oldest open digs, with tile, priority and age;
- each miner's region, pick, squad and job;
- where the picks are;
- the jobs the miners claimed since the last line.

Run 47716151754, days 200 to 700, master `44102889`.

- **Every open dig could be worked.** None was `nostand` or `apart` while miners lived. The 28 to 47 open digs of days 200 to 240 were all `ok`, with 7 to 22 miners in their region.
- **They were the far faces of the deep drifts.** From day 250 the oldest open digs were the ore and gem drifts off the deep shaft (levels −13 to −17) and a drift on level −9. All stood at the routine priority (5) and were 137 to 290 days old by day 400.
- **The few miners with picks had routine work nearer to hand.** The fortress had 2 picks to day 250 and 4 by day 370, among 7 to 22 miners. The miners without one leave a dig to a miner who has one (11 § Assignment). The pick holders spent their days at harvest, planting, crafts and their needs, all at priority 5 like the drifts. Priority is strict and a job does not age, so the drifts stood: 8 digs done in the ten days to day 330, beside 27 crafts and 41 farm jobs.
- **A drift is dug face by face.** A far face opens only once the face before it is dug. Counted from its opening, each face waited its own turn. A first version of the fix counted that way (run 47726466027, `c3694495`). It moved the drifts at about a tile in 25 days, and the oldest designation was still 287 to 537 days old from day 400.

## Decisions made in the work

- **A script change, no rule change.** `raiseWaitingDigs` in `three_years_economy.ts`, called from `checkEconomy` after `raiseWaitingWork`. The player raises an open dig whose tile was designated `DIG_RAISE_AFTER_DAYS` (20) or more days ago one step, to `ROUTINE - 1`, and no further.
  - The age is counted from the job's creation (its designation), not its opening, so each far face of an old drift is raised as soon as it opens.
  - The raise also sets the tile's designation priority (03 `onPriorityChanged`), so an interrupted dig keeps it.
  - **Not past `ROUTINE - 1`**: the food labors are there (`STEP_LABORS`). A dig ahead of them would take the miners who farm off the fields.
  - **Twenty days** is four times `RAISE_AFTER_DAYS` (*unmeasured*), because a drift's faces wait while nearer faces are dug.
- **No designation is dropped.** The trace found none that could not be worked.
- **Not the picks.** The script keeps two picks free with `forge_pick` (`maintain 2`), yet on the change's timeline 2 or 3 picks served up to 50 miners for most of two years. That is its own follow-up (below). The raise does nothing for a drift when its pick holders are soldiers at duty or at their needs.
- **No fun feature.**
- **Filed**: [T-923 few picks among many miners](../../work/T-923-few-picks-many-miners.md).

## Measurements

At `c5c71172` (branch `t911-open-digs`, rebased onto master `15636ac4`) against master `15636ac4` (`t911-base2`).

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `15636ac4` (47854774398) | 4 / 14 | 3 / 19 | 14 / 23 | 43 / 0 | 0 / 0 | 0 / 0 |
  | Change `c5c71172` (47854742986) | 4 / 13 | 3 / 18 | 1 / 30 | 3 / 53 | 6 / 59 | 2 / 63 |

  - Base: falls to the Year 4 siege of 34 (T-914).
  - Change: turns back the Year 4 siege of 29 and the Year 6 siege of 34. One timeline, not a verdict.
  - On the change every open dig from day 200 stands at `ROUTINE - 1`. The deep drift faces still stood open up to 522 days from their designation, though. 45 to 48 of 47 to 50 miners in their region left them for want of a pick. The fortress's 2 picks were mostly held by squad members. That is the follow-up.
- **Before the rebase**, at `357d6376` on base `44102889`:
  - Six-year probe (47799849942): 4 / 13, 1 / 22, 9 / 35, 12 / 43, 53 / 0, 0 / 0. The base (47716151754) had 0 / 17, 3 / 21, 4 / 31, 50 / 2, 2 / 0, 0 / 0.
  - The open digs: from day 300 the oldest was 0 to 102 days old, against 173 to 540 on the base.
  - The paired sweep (47799835585 against 47725034229) passed, deaths −3.5 (−0.21 noises), living −20.25 (−0.56 noises). Its `three-years-p0-3` shift-100 job failed T-156's seven bedrooms witness (5 bedrooms; 79 → 45 living, raw stone and crafts stalled from day 100). That timeline does not recur after the rebase: 80 living on both sides. The `T911_MINERS` trace of it on the change (47854759437) shows the raised digs dug and none open from day 224.
- **Paired sweep** (queued before the batched sweep came in): change 47854679602 against base 47817620663 (`t915-base`, the same commit `15636ac4`): **pass**.
  - Deaths 118.5 → 109.75, **−8.75** (± 12.79 floor, −0.68 noises).
  - Living 1081.25 → 1081.75, **+0.5** (± 36.3 floor, +0.01 noises).
  - Deaths rose in 23 seed-shifts and fell in 26 (−0.43 noises). 80 of 80 moved.
  - Largest movers: `p4-3` shift 0 (+16 deaths, 0 → 5 living), `p2-1` shift 50 (−12, 57 → 77), `p4-2` shift 0 (+10, 46 → 41), `p4-5` shift 100 (+6, 27 → 0), `p2-2` shift 0 (−6, 24 → 62).
  - No seed job failed. Raw stone available at year 3: a mean of 37.5 → 46.6 a timeline.
- **Defence and instrument**: change runs 47854695408 and 47854711698 were queued before the batched sweep and were still pending at hand-back. The base defence at `15636ac4` is 47817815934 (`t915-base`).
- **CI** (run 47854728913 at `c5c71172`): pass. 5,541 unit tests; e2e: 47 passed.
- **Local**:
  - typecheck and lint pass.
  - vitest `t911-waiting-digs` passes.
  - It fails without the change, with the raise made a no-op: 2 of its 3 tests fail. The dig stays at 5 where 4 is expected.
