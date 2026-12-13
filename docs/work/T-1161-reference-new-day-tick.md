# T-1161 — The reference fortress's new day and hours still take 20 to 50 ms a tick at 4×

**Source:** T-1154's measurement (the reference fortress at 4×, `test/perf/reference_ticks.test.ts` with `REFERENCE_TICKS=3000` on GitHub's runners, measure run 49049162457) · **Size:** M · **Needs:** — · **Status:** open

## Why

After T-1154 the goods without a home go back to hauling a thousand an items tick, and the four ticks of 80 to 86 ms they cost on a runner between ticks 2,500 and 3,000 after the load are gone. The worst ticks left over 3,000 ticks are the new day's (tick 800 after the load: 50 ms; 69 ms before) and the hours' (22 to 36 ms, ticks at multiples of 50), against the 20 ms worst tick of performance-budget.md. T-1153 named what the new day does on this fortress: 18 threats' renown reads 13's `portableWealth` over all 25,000 items (about 23 ms locally), the connectivity pass relabels (about 33 ms locally), and a caravan may arrive. The hours carry 13's slow sweep (`sweepForeign`) and the hauls' turns.

## What to do

Time the new day's tick by system on the reference fortress (on GitHub), and cut the largest part without changing what it decides: for instance keep the portable wealth by item as the stock counts and `wealthCached` are kept, or spread the connectivity relabel. Then the hours' tick the same way. World hashes stay unchanged unless a rule is changed, which then needs the paired sweep.

## Tests

`reference_ticks.test.ts` with `REFERENCE_TICKS=3000`: the new day's tick within 20 ms on a runner; a unit test for each cut that decides as before.

## Progress

Pass 1 (branch `t1161-day-tick`; world hash `d16745d7c81b0cb5` unchanged throughout). `test/perf/reference_ticks_breakdown.test.ts` names each slow tick's parts by system, handler and core pass, and profiles named ticks (`REFERENCE_PROFILE=799,800`).

What the slow ticks were (one pass on a runner; ticks after the load):

- **799, the new day:** a caravan arriving (20's `DayPassed`: `spawnCaravan`, each good created then flagged `Merchant`, and the hillfolk's scan of every item for caged bandits), renown's `portableWealth` (18), and 13's hourly sweeps (`sweepForeign`, `restockHospitals`).
- **800, the tick after:** the path queue spending its whole `PATH_NODES_PER_TICK` budget on the caravan's long paths (most of the "connectivity pass"; the relabel itself is under 1.5 ms), 13's items tick, and 11's trigger on each created good.
- **1300:** a dwarf's drink search (`findItem` through `containedItems`), about 20 ms on a fast runner. **The hours (multiples of 50):** 13's items tick (`takeTurns`, `clearAside`), 8 to 20 ms.

Cut, deciding as before:

- Portable wealth keeps each item's terms by entity slot (13 § Portable value), written as the stock counts are and rebuilt on load: renown's day fell from 13 ms (fast runner) / 27 ms (slow) to 3 / 9 ms on the caravan's day and under 3 ms on another day.
- 11's `trigger` reads only the jobs blocked for its reason: 11's `ItemCreated` on the tick after the caravan fell from 12.7 to 3.3 ms (slow runner).
- The testing preset's enchantments go through 13 (`setEnchant`), so the wealth and the kept terms see them.

Measured (`reference_ticks.test.ts`, `REFERENCE_TICKS=3000`): before, on a fast runner (average 3.6 ms) worst 40.8 ms (tick 800), 26.5 (799), 22.7 (1300), run 49075572949; on a slow runner (average 6.1 ms) worst 70.9 (800), 62.6 (799), run 49075810684. After, on a slow runner (average 5.9 ms): worst 55.2 (800), 41.4 (799), 36.3 (1300), run 49077016920; the other new day's tick (1999) 24 ms there, of it 13's hourly sweeps 12.

Not met: 20 ms. Next steps, largest first:

1. **The path queue after a caravan arrives** (about 18 ms fast, 33 slow): the budget is a rule (`PATH_NODES_PER_TICK` = 24,000, performance-budget.md). Either a smaller budget for non-dwarf walkers' long paths (a rule change: paired sweep), or faster expansion (`horizontal`, `cost`, `blocksMovementAt` in `pathfinding.ts`).
2. **The caravan's arrival** (15 ms fast, 30 slow): create the goods with `Merchant` set (no hauling look at each), and find caged bandits through the cage types, not a scan of every item. Each changes the order of what hauling looks at: check the hash.
3. **13's hourly sweeps** (`sweepForeign`, `restockHospitals`, 5 ms fast, 11 slow): they read every item on every stockpile each hour; keep the foreign items in `noHome` and the hospital candidates as sets.
4. **13's items tick on the hours** and **the drink search** (tick 1300).
