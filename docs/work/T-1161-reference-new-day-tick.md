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

Pass 2 (branch `t1161-pass2`; every decision as before, world hash `d16745d7c81b0cb5` unchanged). Cut:

- **The caravan's arrival:** its goods are created `Merchant` (`ctx.spawn.item`'s `flags`), and the hillfolk find caged bandits through 13's `occupiedCages()` rather than a scan of every item.
- **13's hourly sweeps:** `sweepForeign` takes the foreign goods out of `noHome` in one pass, and `restockHospitals` reads only the items of the types a hospital stocks (`hospitalTypes`) on the stockpiles.
- **The path queue:** each node asks each cardinal corner once and reads the heuristic once an edge, and a tick of the queue keeps the tile graph's answers per tile for one class and mover (`EdgeMemo`). The A* gives the same paths: `test/unit/t1161-astar-same.test.ts` checks it against a plain A*.
- **The drink search:** a stockpiled-container search ranks its candidates first and asks `acceptable` in that order. 13 keeps the list of the drinks in barrels while no container and no item type changes.

Measured on slow runners, comparing with the base run's ticks (base `reference_ticks_breakdown`, run 49101499000; after, run 49105518386, average 5.5 ms):

| Tick | Before | After |
|---|---|---|
| 800 | 88.6 to 117 ms (connectivity pass 25 to 33) | 66.4 ms (connectivity pass 9.1) |
| 799, the new day | 46.6 to 63 ms (20's `DayPassed` 24 to 35) | 32.6 ms (20's `DayPassed` 12) |
| 1300 | 58 to 73 ms (10's drink search 30 to 39) | 50 ms (10's drink search 24.5) |

`reference_ticks` (`REFERENCE_TICKS=3000`), run 49105526148, slow runner, average 6.65 ms: worst 47.2 ms. The worst ticks were 800 (47.2), 1200 (43.3), 1300 (38.9) and the hours after 1500 (34 to 39). The base, run 49102520556, was a fast runner (average 4.5 ms): worst 43.3 ms.

Not met: 20 ms. What is left is mostly **13's items tick**, which every items tick spends 10 to 15 ms on (slow runner). Next steps, largest first:

1. **13's items tick** (`hauling.tick`), 10 to 15 ms every 10th tick, and 30+ on the turns (ticks 1200, 2400: `takeTurns` → `waitingByKind`, `takenOf`):
   - Keep `waitingByKind` across items ticks, updated as `noHome` changes, instead of rebuilding it at each turn.
   - `clearAside`'s blocks out of the way are rebuilt every tick (`asideBlocks` is keyed by tick, since nothing counts map changes). A map change counter in `Map3D` would let them last while nothing changes.
   - `outOfTheWay` asks `itemsOn(t)`, which allocates; it only needs to know whether any item is there.
2. **Tick 800, the raid's arrival:**
   - 15's tick: 8 ms.
   - 16's `ItemCreated`: `reequipAllSquads` once a tick with created items, 7 ms. Running it less often is a rule question.
   - The path queue's remaining 9 ms is the budget's worth of expansion. A smaller `PATH_NODES_PER_TICK` for non-dwarf long paths is an option, but it is a rule change and needs a paired sweep.
3. **11's tick spikes** (ticks 189, 497, 900: 12 to 24 ms) with 16's `ItemCreated` (7 ms).
4. **The drink search** (10's tick at 1300, 24 ms slow): what is left is `acceptable` and `findItem`'s rings over many barrels. A per-tick memo of the ranked list by holder would help.
