# T-911 — The three-year script's dig designations stand open for most of a year

**Source:** [T-902's work file](../archive/tasks/T-902-mason-stone-out-of-reach.md), the `T902_STONE` trace of `three-years-p4-2` at peril 4 (run 47607296322, master `78ee8b71` with the trace) · **Size:** M · **Needs:** — · **Status:** open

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
