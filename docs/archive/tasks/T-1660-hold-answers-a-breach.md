# T-1660 — A squad on hold stands by while the hall is killed a few tiles away

**Closed:** 2026-12-25.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), "Which defence", and [hold in a siege](../../../reports/balance/2026-12-25-hold-in-a-siege.md) · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

A siege came into the hall by a tunnel, behind the gate. The squads on hold kept their posts ten steps from the killing. Replayed 30 times from the play-test's save, hold left 10.6 ± 4.1 of 57 dwarves alive and pursue 20.2 ± 6.7. The rules of 12-25 (closing up, the broken gate, striking back in Dread) do not change that: they act at a post.

## What to do

1. Try the play-test's rule: a squad on hold goes to whoever is inside the hall, and back to its post when nobody is. Say what "inside" is (under a roof, on the fortress's side of its doors), and who stays at a gate that is under attack at the same time.
2. Measure it in a real hall, not in the gatehouse arena alone. A rule that kept squads out of every doorway saved 3 to 8 dwarves a raid in the arena and cost 6 of 57 in the hall.
3. With it, look again at a squad on hold just inside an open doorway: pursue loses 6 fewer there at peril 4 in iron.

The replay is `test/perf/siege_replay.test.ts`; its head says how to run it on a branch that has the save.

## Done when

Hold loses no more than pursue in that siege, the gatehouse arena's figures for hold are no worse, and the Military panel's line for hold says what it does.

## So far (2026-12-25)

Item 1 is in the game: 16 § Squads, To the rescue. A squad on hold with nobody at its posts goes to a foe who attacks one of the hall within 12 tiles, and back. In that siege 14.3 of 57 live in place of 7.5; the arena's figures for hold are as they were, and the panel says it. Pursue still saves ten more there (24.4), so the first condition is not met. A longer reach and help for soldiers attacked elsewhere were tried and dropped ([the report](../../../reports/balance/2026-12-25-front-of-a-tile.md)).

## Decision

2026-12-25, orchestrator: closed with the rescue rule. Hold is the order for a gate and pursue the one for an enemy inside; the panel says so, and with four to a tile hold loses 3.3 where pursue loses 16.2 behind a gate. That pursue saves more in a hall already entered is as it should be.
