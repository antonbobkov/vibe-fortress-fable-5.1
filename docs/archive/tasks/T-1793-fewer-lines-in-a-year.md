# T-1793 — The lines I stopped reading

**Closed:** 2026-12-26.

**Source:** [play-test 57](../../../reports/audits/2026-12-26-playtest-57.md), finding 6 · **Kind:** text · **Severity:** middle · **Size:** S · **Needs:** nothing · **Status:** open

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

## Decision

- **A full stockpile** is told only while something lies about for want of its room, once a season as before. It is asked of 13 (`waitsForRoom`): a thing without a home that this pile takes. Looked at when the pile fills and at each game hour after.
- **An idle workshop's order** is told once a year with the same words, not "once an order": two orders for the same thing at the same workshop read the same to the player.
- **Wild animals** that arrive in a cavern no dwarf can walk to are not told. An alert of a dangerous one stays, wherever it is: no danger was taken out of the log (the rule of the log's own review). On the surface the herds stay, once a season a kind: they can be hunted.
- **One line for a hunt.** "Frode has brought down a deer." The blows, the lost limb and the death note of the quarry are left out, except when it turns on the hunter. A wild animal that one of ours kills without a hunt has its death line alone, and it stands in the Combat tab too.
- **Saves** are said on status row 2 only, the quick save, the season's and the kept snapshots alike.
- **The fox was no lie of the log but of the hunt.** Measured: a kill's `CreatureDied` is read at the end of the tick after the blow. In between 08 ticks, and a beast on the map's last tile is taken off the map; then 11's hunt finds it gone with no death read. The hunt now asks 17 whether it was killed (`wasKilled`) and waits for the end of the tick. That order is the one the test plays; in the others the beast is still there when its death is read.
- **Not saved**, as before: which piles are full and not told yet. After a load such a pile is told when it next fills.
