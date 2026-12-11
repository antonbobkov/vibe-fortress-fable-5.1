# T-918 — T-156's gate walls witness fails a fortress fallen to one dwarf

**Closed:** 2026-12-07, in b1cd7d54.

**Source:** [T-909's work file](T-909-depot-goods-no-room.md), its change sweep 47715244444, job `sweep (p4-3, 0)` · **Size:** S · **Needs:** — · **Status:** open

## Why

On T-909's change, `three-years-p4-3` at shift 0 lost 19 dwarves (a raid on day 153, an ambush on day 156, two killed on day 317) and ended Year 3 with one dwarf living. Its sweep job failed `fortressWitnesses`' `gate walls built`: a wall of the gate stood unbuilt at the end, longer than `GATE_WALL_REBUILD_TICKS` after it was lost. The witness asks it of every fortress with a living dwarf (`y3Pop > 0`), while the rooms witness asks its rooms only of a fortress of `ROOMS_WITNESS_POPULATION` adults. A fortress of one has no hands to rebuild a wall, so the job fails for a collapse that the sweep's figures already count, and the sweep run shows red.

## What to do

- Decide what the gate witness asks of a fortress too small to work (excuse it below a population, as the rooms witness does, or keep it and accept the red job), and record it in testing-strategy.md § The long scenarios.

## Decisions made in the work

- **The gate is excused below the embark party's size, as the rooms are.** `GATE_WITNESS_POPULATION` (in `test/scenarios/three_years_fortress.ts`) is `ROOMS_WITNESS_POPULATION`, seven adults: a fortress that ends Year 3 with fewer is not asked for its gate walls or doors. Below seven a remnant's hands go to food, drink and the wounded first, and its builders may be dead (three of the seven founders hold the construction labor). Seven and not a smaller count, since one figure for "a fortress the script runs as designed" is easier to read than two, and the witness loses little: the reference sweep's fortresses averaged 58 living at the end of Year 3, so nearly every fortress is still asked, and the failure the witness exists to catch (the script not putting the gate back, as T-567's priority bug in a full fortress) shows there. T-426's unit test shows three dwarves with logs at hand can rebuild a wall in time on a bare map; a raided remnant is not that map.
- **The doors too, not only the walls.** Hanging a door again is the same work for the same hands; asking it of one dwarf would fail the job the same way. The squad is still asked of every living fortress.
- **A fortress that grows back has five days.** One seen with fewer than seven (`roomsShortTick`, noted by `checkFortressRooms`) within `GATE_WALL_REBUILD_TICKS` of the end is not asked, the time a wall lost is given. The rooms' two seasons are for digging and furnishing; a wall or a door is days.
- **No sweep.** The witness only reads the world at the end of a run, so no sim figure moves. The existing T-846 and T-902 door-witness tests now field a crew of seven so the gate is asked of them.

## Measurements

- CI 47860867883 on 34c8f261: pass (checks, four unit shards, e2e).
- The failing case again, `three-years-p4-3` at shift 0 alone (measure 47860874064, suite perf, `THREE_YEARS_SHIFT=0`): pass, but it does not reproduce the one-dwarf ending. On this master the fortress went extinct on day 305 (20 dwarf deaths, 22 raids), so no witness was asked (`y3Pop > 0`). `test/unit/t918-gate-witness.test.ts` is the proof: a one-dwarf fortress with no gate standing is not asked for it (the test fails without the change), a fortress of seven is.
