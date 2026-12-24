# T-1539 — The drowned rise in a pocket of trees and stand there all night

**Closed:** 2026-12-24, in 96528c391.

**Source:** the burying halls played on the final code (`reports/audits/2026-12-23-unquiet-dead-sweeps.md`, run 51522011318) · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

## Why

On 29 of the 124 mist nights no drowned came within 14 tiles of the gate, 18 of them in two forts of sixteen. Some of the mere's shore cannot be left: trees shut it in on the land side, and from the bank there is no step down into the water, for the drowned either. On `three-years-p2-2` the pocket at (49,61) has 15 tiles; on `three-years-p4-1` the shore tile (72,43) is alone. (Both were counted on the map at embark, 96 tiles wide.) `mereShore()` gives those tiles to a rising like any other.

The party's leader decides for all: a leader in a pocket reaches no one, so the party's goal becomes a tile of the pocket. On `three-years-p2-2` at shift 50, day 67, the other drowned had a way to a dwarf out by the gate, and stayed on the shore too. The night was announced, the hall called everyone in, and nothing came.

## What to do

- **Proposal:** the drowned come out only on shore tiles from which the wagon's tile can be walked to; with none, on any shore tile, as now.
- It brings more of them to the gate, so it moves row 8: play the burying hall and the never-burying hall again (32 jobs). The rate now is 0.15 and 0.12 traced deaths a fort a year, against a line of 1.

## Done when

- A shore tile shut in by trees raises no one while another has a way out; a unit test, and the line in 18 § Mist nights.

## Decision

2026-12-24, t-fix-mere-shore: built, with one thing the proposal missed.

- **The rule** (18 § Mist nights, The shore they come out on; `withWayToWagon`, `threats/way.ts`): at the dusk itself the shore is the tiles from which the wagon's tile can be walked to by the class of the row's species.
- **The bodies too.** The leader in the pocket was no drowned of the count but a bog body: the mere gave it up on its bank tile in the pocket, no hauler could reach it, and it rose there every mist night, at the head of the party. In the two forts of the proposal the mere gave up fifteen bodies and none was buried. So a body comes up by the same rule, on the nearest shore tile with a way.
- **A hall behind locked doors:** when no shore tile has a way to the wagon, the ground nearest the wagon's tile is taken, doors passed through; a wagon's tile that has been built on is covered the same way. With no such ground, all of the shore as before; with no shore, `no_way` as before.
- **Not `nearestReachable` alone:** its search steps past the corners of trees, so it finds a pocket too. The ground nearest the wagon wins.
- **Cost:** 22's labels answer, under 0.1 ms for a shore of 30 tiles on the 96-tile map. The search for a locked hall ran 0.2 and 2.3 ms for one piece of ground, once at a mist night's dusk and once at its sunrise.
- A body already lying in a pocket, or one trees have grown round since, still gets up where it lies.

Tests: `test/unit/threats/t1539-shore-with-a-way.test.ts` (the first two fail without the change).

**Row 8 again** (run 51542258078, 32 jobs): 0.10 traced deaths a fort a year in the hall that never buries, none in the hall that buries; no fort lost to the drowned; within 14 tiles of the gate on 95% and 96% of the nights.
