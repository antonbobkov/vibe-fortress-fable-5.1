# T-1793 — The lines I stopped reading

**Source:** [play-test 57](../../reports/audits/2026-12-26-playtest-57.md), finding 6 · **Kind:** text · **Severity:** middle · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

One year and three seasons, the log read as a player reads it. These I stopped reading by the first autumn, and with them I missed better ones:

| Line | How often | Pick |
|---|---|---|
| "Stockpile #1 (Everything) is full." | 35 and more | Only when something lies outside for want of room, once a season for each pile |
| "Carpenter's workshop #1 is idle: no bar for its shield order." | 22 and more | Once an order. After that the order's own row says it |
| "4 deer have arrived.", also cave animals behind rock | 20 and more | Only what can be hunted or can hurt us; nothing out of a closed cavern |
| "Frode hits a deer", "A deer has been killed by Frode", "Frode has brought down a deer" | three for each kill | Only the last |
| "Saved Forgehold, Day 1 of Summer, Year 1. x2" | each season | Status row only |

**One of them is not so.** "A fox has been killed by Leif Wolfeye." "The fox got away from Leif Wolfeye." "Leif Wolfeye has slain a fox." Spring 2, in the tutorial, all in one hour.

## Cause

`stepHunt` in `src/systems/jobs/steps.ts` takes a quarry that is gone, with no `diedTick` on the job, for one that fled the map. `diedTick` is set when the death's event is read (`src/systems/jobs/index.ts`). That a step can run between the two is my reading, not measured. The full piles are `announceFilled` in `src/ui/announcements.ts`; T-1641 and T-1699 thinned them before.

## Tests

- A kill with one blow, in each order of the systems: no `HuntAbandoned`.
- One deer hunted: one line.
