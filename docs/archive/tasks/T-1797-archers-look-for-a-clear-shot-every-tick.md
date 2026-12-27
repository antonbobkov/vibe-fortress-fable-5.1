# T-1797 — Archers without a clear shot look for one every tick

**Closed:** 2026-12-26, in 4f8cf0fa5.

**Source:** T-1796 (t-shelter-speed), the look at what is slowest once a sheltering hall is cheap · **Kind:** performance · **Severity:** low · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

In the save `B2-pursue-half` of play-test 43 (49 dwarves, 59 hostiles, the Hearth alert) the largest single part of a tick is the held shot of 16. Of 28 ms a tick on a loaded machine (15 ms on a quieter one, 100 ticks after 20), 4.4 to 4.7 ms went into `nearestClearTarget` (`src/systems/combat/clear-shot.ts`). `clearLineStep` with `clearLineTile` (`kiting.ts`) asks it for each tile an archer might step to, so 3 to 4.5 ms of that is the step aside. All of 16 took 9 to 10 ms.

On the other siege save looked at (`b37-sp6` of play-test 49, 70 dwarves and 58 hostiles) and on `c20b-side-stone-troll` of play-test 51 it hardly shows: few archers wait there.

## What to do

Every call gathers the creatures in range by the spatial index and asks of each whether it is hostile, once a tile. The hostiles in reach of any tile of the step could be gathered once an archer and tick, and the line drawn only to those. The order (distance, then id) and every draw must stay as they are: no world hash may move.

## How to measure

`SHELTER_SAVES=<save> SHELTER_TICKS=100 SHELTER_PROFILE=1 npx vitest run -c vitest.perf.config.ts test/perf/t1796_shelter_ticks.test.ts`; with `SHELTER_HASH=<folder>` it writes the world hash of every tick, to compare with the code before.
