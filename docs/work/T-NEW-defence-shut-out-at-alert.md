# T-NEW — Dwarves outdoors when the hearth alert locks the gate are shut out and cut down fleeing to the map's edge

**Source:** [T-1203](T-1203-three-year-script-builds-round-wagon.md) (defence_seeds 49296083719 against master 49286429187 and the pre-T-1191 base 49162969620; traces 49297891868, 49297905075, 49325013202, 49325019042, 49333998623, 49334005040) · **Size:** M · **Needs:** none · **Status:** open

## Why

With the three-year plan laid out round the centre wagon (T-1203), `defence_seeds`' dwarf deaths and living come back to the pre-T-1191 base (2.12 against 2.14 deaths a seed, 39.2 against 39.8 living), but dwarves killed by raids do not: 4 (base) → 13 (master, the plan by the edge) → 19 over the 64 raids. 14 of the 19 are on `defence-year-6` (cadences 25, 45, 50, 55; master 2 there); on the other seven seeds they fell from 11 to 5.

Traced (t915 probe, branch t1203-script-wagon): on `defence-year-6` at cadence 25 the hearth alert is raised on day 118 for the Gloam raid of day 119. Dwarves outdoors then (hauling to the trade depot, hauling to a surface stockpile south of the wagon, drinking at the surface drink stockpile, planting the surface field, chopping) are left outside the locked gate: the follow lines show each of them unable to reach the dwarves inside from then on. When the raid comes they flee, away to the map's west and north edges, and are cut down there: (46, 2), (13, 24), (0, 17), (3, 14), (1, 0). At cadence 55 the same raid killed two planters and a drinker by the wagon and the gate. On master (the plan by the edge) the raid deaths traced on `defence-year-3` and `defence-year-4` were the same kind: depot haulers, outdoor crafters, a drinker and choppers outdoors at the alert, fleeing to the edges.

## What to do

Find why the script's alert leaves these dwarves outside: the hauls and outdoor work that go on after the alert is raised a day ahead of the raid, the second line's letting-in (`foundLetIn`, `keepInnerLine`) for dwarves on the surface rather than between the doors, and whether a dwarf shut out could be let in before the party reaches the gate. Fix it in the script (or file the rule it needs), and judge it by `defence_seeds` against T-1203's run.

## Tests

A unit test on a shut-out dwarf at the alert; `defence_seeds` paired with 49296083719.

## Decision

2026-12-14, by the builder under the owner's standing "decide without asking": **the dwarves were shut out by a race in 14, not by the script or the shelter rule, and the race is fixed in 14.** The probe (`test/perf/t_shutout_probe.test.ts`, `defence-year-6` at cadence 25, run locally to day 119) shows the gate's two doors and the second line's four locked on tick 140419, the tick the alert was raised, with five civilians on the surface (a depot hauler, a crafter, a planter, a hauler and a chopper); from the next think they had no shelter (19 `retreatTile` −1), worked on as under Watch, and were the five killed on day 119. 14 looks at its doors every 10 ticks (phase 9), and a tick's events are handled after the systems' ticks: an alert raised on a tick of 14's look was seen by `tickAlertDoors` before 14 had handled its `AlertChanged`, so each door had no `alertAt` yet, and `alertLockDue` took that for a door whose kept lock waits only on its doorway (19: "a door whose lock still waits on a creature in its doorway takes the alert's lock as soon as the doorway is clear") and locked it at once. One alert in ten, in play; at a script cadence of 25 every other one, and on `defence-year-6` both raid alerts (days 62 and 118) fell on it. The rule stands as the spec had it (the grace starts when the `AlertChanged` is handled); 14 now does not look at its doors under a `hearth` alert whose change it has not handled (a derived `alertHandled`, taken as the alert as it stands on a new or loaded store, since the fortress is loaded before the systems and a game is saved between ticks). 19 § Hearth alert retreat says so. Nothing in the script changes: with the grace, a dwarf outdoors at the alert retreats and the gate locks behind it, as the unit test shows; the second line's letting-in (`foundLetIn`, `keepInnerLine`) was opening for the dwarves shut between the doors and was not the cause. A dwarf still far out when the grace (`ALERT_LOCK_GRACE_TICKS`, 400) runs out is shut out as before: the spec's price of a grace, judged by `defence_seeds`.

## Progress (branch t-alert-shutout)

- Fix: `src/systems/buildings/build.ts` (`tickAlertDoors`, `alertHandled`, `alertAsHandled`), `src/systems/buildings/index.ts` (init and load). Spec: 19 § Hearth alert retreat.
- Test: `test/unit/alert-door-grace.test.ts` (2): the alert raised on each of the ten ticks of 14's door cadence leaves the gate open to a dwarf outside; a dwarf outdoors at an alert raised on 14's tick walks in before the gate locks behind it. Both fail without the fix.
- Probe: `test/perf/t_shutout_probe.test.ts` (SHUT_PROBE=1; SHUT_SEED, SHUT_WATCH, SHUT_FROM, SHUT_TICKS, SHUT_EVERY, SHUT_NEAR).
- Runs (base: T-1203's sweep 49296077395 and defence_seeds 49296083719 on `9bd2ffe4`, the same simulation as this branch's base; origin/master merged in is render and performance work): sweep 49371724340 (paired with 49296077395), defence_seeds 49371728779. Pending.
