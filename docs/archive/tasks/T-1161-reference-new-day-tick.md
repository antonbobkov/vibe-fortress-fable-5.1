# T-1161 — The reference fortress's new day and hours still take 20 to 50 ms a tick at 4×

**Closed:** 2026-12-14, in 447ee644.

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

Pass 3 (branch `t1161-pass3`; every decision as before, world hash `d16745d7c81b0cb5` unchanged). Cut:

- **13's turns at a stockpile's slots:** `noHome` by kind (`WaitingIndex`, `src/systems/items/waiting.ts`) is built at load and kept as `noHome` and its goods change, instead of being read from every good at each turn. A turn walks only the kinds the stockpile's filter takes (`TurnOrder`), with the filter's answer by kind kept while no stockpile and no zone changes. A hospital's or a linked stockpile's turn first asks whether any waiting good's kind could pass (`mayTakeAny`): at tick 1200 that dropped 24,000 `accepts` calls to 46.
- **13's tiles out of the way:** the tile lists of each chunk last across ticks, kept by the map's per-chunk write count (`Map3D.chunkWrites`) and 13's loose-item stamp per chunk (`looseItemsStamp`). Only free tiles are sorted. "Any item here" and "the items here" no longer allocate (`spatial.someAt`, `spatial.eachAt`).
- **13's containers:** the reservations keep, by container, the items promised to it (`Reservations.promisedTo`), so `pendingIn` and `scanContainers` no longer walk every reservation.
- **11's spikes (ticks 189, 343, 497, 667, 900):** `findUnits` read every raw stone (4,790) or log (1,718) to fetch one. It now reads the first `FIND_UNITS_FIRST` (8) matches and stops when one of them holds the units alone. The choice is then the same, because `findItems` of fewer matches is the start of the same order. `test/unit/t1161-kept-reads.test.ts` checks this against the full read.

`reference_ticks` (`REFERENCE_TICKS=3000`), with each run's average tick beside its worst:

| Run | Branch | Average | Worst | Ticks at 1200 / 1300 / 800 |
|---|---|---|---|---|
| 49126560919 | master | 5.82 ms | 38.6 ms | 35.6 / 34.3 / 38.6 |
| 49126555357 | pass 3 | 5.57 ms | 36.9 ms | 24.7 / 28.0 / 36.9 |
| 49126558098 | pass 3 | 4.64 ms | 34.2 ms | under 20 / 21.7 / 34.2 |
| 49126112126 | pass 3 (fast runner) | 3.03 ms | 22.4 ms | 12.8 / 15.3 / 22.4 |

On master's 5.8 ms runner, 138 ticks were long. On pass 3's 5.6 ms runner, 49 were. Tick 189 fell from 33 to 25 ms in a single-pass breakdown (11's tick from 18.8 to 5.0).

Not met: 20 ms. On a typical runner the worst ticks are now 800 (34 to 37 ms), 799, the new day (25 to 29), 1300 (22 to 28) and some items ticks after 2500 (21 to 26). Next steps, largest first:

1. **Tick 800, the raid's arrival** (single-pass breakdown run 49126117563, average 3.7 ms: 52 ms):
   - 13's tick: 14 ms. `clearAside` 1.9, `containersIn`/`requestContainers` 1.3, `bestFor` and the haul creation.
   - The connectivity pass: 9 ms.
   - 15's tick: 6 ms. `layEgg` → `freeNestBox` → `byTag` 1.4, and `standingThoughts` → `bedroomOf` 1.5.
   - 16's `ItemCreated` (`reequipAllSquads`): 5 ms, of which `kitPool` is 2.3 (`entities.with(C.Item)` over every item). A kit pool kept by item type would give the same pool without the scan. Running the re-equip less often is a rule question, not taken.
   - 11's tick and its `ItemCreated`: 6 ms.
2. **The new day (799):** 20's `DayPassed` 9 ms, 18's `DayPassed` 5 ms, 13's `HourPassed` 4 ms.
3. **The drink search (10's tick at 1300):** 14 to 16 ms in a single pass. `select` → `start` → `source` → `findItem` 7 to 8 ms, `water` 4.6 ms, `hasUrgent` 4 ms, `findFleeTile` 2.2 ms.
4. **13's items tick after 2500** (12 to 19 ms in a single pass): `takeTurns` is now about 6 ms at a turn tick. The rest is `bestFor` → `scanContainers`/`containersIn` over the barrel stockpiles, and `clearAside`.

Pass 4 (branch `t1161-pass4`; every decision as before, world hash `d16745d7c81b0cb5` unchanged in every run). Cut:

- **16's kit pool** reads the weapons, armour and ammunition from 13's items kept by type (`items.ofTypes`) instead of every item.
- **14:** a zone's room, a dwarf's bedroom, the buildings of a tag and the tile of a building's linked furniture are kept while no room, zone or building changes.
- **13's tiles out of the way:** the answers of a tick are kept by tile, and a chunk's free tiles in the item's area are read once. A tile in no area reaches none.
- **13's containers on a stockpile** (`containersIn`) are kept while no position, container, building, zone or stockpile tile changes. `requestContainers` skips a class no stockpile wants before counting.
- **The drink search:** the barrelled drinks that may be taken are kept while no item or container changes. Those a dwarf's area reaches are kept while nothing is placed and no building or label changes. At 1300, `findItem` fell from about 9 ms to 2 ms locally.
- **The new day:** a container's contents take one more item without a sort. Portable wealth keeps each item's portable value at the cap. `sweepForeign` reads the items on the stockpile tiles when those are fewer than the goods without a home.

`reference_ticks` (`REFERENCE_TICKS=3000`), with each run's average tick beside its worst:

| Run | Commit | Average | Worst | 800 / 799 / next |
|---|---|---|---|---|
| 49135073509 | wip 1 | 4.95 ms | 32.0 ms | 26.6 / 22.1 / 1300 32.0 |
| 49136629992 | wip 2 | 3.87 ms | 21.7 ms | 21.7 / 20.5 / 2750 15.8 |
| 49137207039 | wip 3 | 4.31 ms | 21.7 ms | 21.7 / 17.5 / 500 18.0 |
| 49138203502 | wip 4 | 4.10 ms | 21.2 ms | 21.2 / 20.0 / 2750 16.9 |
| 49138206491 | wip 4 | 3.96 ms | 20.0 ms | 20.0 / 17.8 / 530 14.5 |

Long ticks fell from 21 (wip 1) to 2 to 5. Tick 1300 is no longer among the slowest (15 ms). The items ticks after 2500 are at most 17 ms.

Not met: 20 ms on a typical runner. Ticks 800 and 799 still stand at 20 to 21 ms on a 4 ms runner. Next steps, largest first (single-pass breakdown run 49138208944, average 3.25 ms):

1. **Tick 800** (37 ms in a single pass):
   - 13's tick (10.6 ms): about 500 goods without a home come back to `wants` at once (`returnSome`, `NO_HOME_RETURNS_PER_TICK`). Each is foreign on a stockpile, finds no stockpile with room (`bestFor` null or full) and no tile out of the way (`asideTile` -1 for all of them). Each costs `wantsHauling`, `bestFor` and `clearAside`, about 20 µs locally. An answer kept by the item's kind, stockpile and area for the tick would need proof that nothing it reads changes between items. A smaller return budget is a rule question.
   - The connectivity pass (8 to 11 ms): the budget's worth of expansion (`PATH_NODES_PER_TICK`), about 0.3 µs a node. What is left is micro-work in `forEachEdgeMemo`, `vertical` and the edge sink.
   - 11's tick and `ItemCreated` (`trigger('missing_input')` and `trigger('no_tool')` walk the blocked jobs once per created item), 08's tick, 16's `ItemCreated` (now about 1 ms).
2. **The new day (799)** (22.6 ms in a single pass):
   - 20's `DayPassed` (7.7 ms): the caravan's goods made one by one (`createOne` with its listeners: hauling's `examine`, `indexItem`), `putStacks` and `putIn`.
   - 18's `DayPassed` (6.5 ms).
   - 13's `HourPassed` (2.0 ms): `sweepForeign`.

Pass 5 (branch `t1161-newday`; every decision as before, world hash `d16745d7c81b0cb5` unchanged in every run before master's T-1178 was merged in). Cut:

- **11's triggers:** a trigger of a reason a second time in a tick reads no job unless a job was blocked, unclaimed or put off since (the caravan's goods each triggered `missing_input` and `no_tool`).
- **Portable wealth:** the kept terms grow with the entity slots (they were read afresh past the first growth), so renown's day reads them and no item.
- **A good made in a container** (the caravan's goods in their bins) is notified once, as created, not again as contained.
- **13's sorted lists** take a sorted run of ids in one merge in place.
- **The path queue:** a node inside the map finds its neighbours by offset, and a tile known to have no vertical edge for the class is not asked again in the tick.
- **13's goods without a home on the hours:** `bestFor`'s answer that found no slot is kept for the pass by what it reads of a loose good (kind, units, age, the stockpile it lies on, whether stored and whether a holder is set), for kinds whose stockpiles all answer from the shared scans; it is forgotten with any reservation. `isStored`, read by `wantsHauling`, is not read again by `bestFor`.

`test/perf/reference_ticks_breakdown.test.ts` takes `REFERENCE_BREAKDOWN_PASSES=3` to name the parts of a warm pass.

`reference_ticks` (`REFERENCE_TICKS=3000`):

| Run | Commit | Average | Worst | Slowest ticks |
|---|---|---|---|---|
| 49275865623 | master (base) | 4.07 ms | 20.2 ms | 800 20.2, 799 19.7, 2750 16.2 |
| 49279818811 | wip 1 | 3.72 ms | 20.3 ms | 800 20.3, 799 18.7, 500 18.4 |
| 49279825044 | wip 1 | 5.20 ms | 26.4 ms | 800 26.4, 500 23.3, 799 21.7 |
| 49283735240 | wip 2 | 3.89 ms | 17.7 ms | 800 17.7, 799 17.3, 500 15.7 |
| 49283742541 | wip 2 | 5.19 ms | 24.1 ms | 799 24.1, 800 22.0, 530 19.6 |
| 49284772403 | wip 3 | 3.37 ms | 16.2 ms | 800 16.2, 500 15.9, 799 14.1 |
| 49284780965 | wip 3 | 2.95 ms | 16.1 ms | 800 16.1, 500 14.6, 799 13.0 |
| 49285190339 | wip 3 | 3.95 ms | 21.2 ms | 1300 21.2, 799 17.0, 800 17.0 |
| 49285195346 | wip 3 | 3.35 ms | 17.0 ms | 800 17.0, 500 16.9, 520 14.7 |
| 49285200866 | wip 3 | 5.21 ms | 28.5 ms | 799 28.5, 800 24.9, 500 21.5 |

After master's T-1178 was merged in, master's hash is still `d16745d7c81b0cb5` (run 49286298055, average 3.23 ms, worst 18.7 at tick 800) and so is the branch's (run 49286309833, average 5.2 ms, worst 23.8 at tick 800).

On runners whose average tick is 3.0 to 3.4 ms the worst tick is now 16 to 17 ms. Tick 800 on a slow runner fell from 74 to 27 ms in a single pass (breakdown runs 49275850915 and 49284790267); renown's portable wealth from about 5 to 0.5 ms.

Not met: 20 ms on every runner. On a 4 ms runner the drink search's tick 1300 can reach 21 ms, and on a 5.2 ms runner the new day and the hours reach 22 to 28 ms. What is left (warm pass 3 of breakdown run 49284790267, a 5.7 ms runner), largest first:

1. **13's items tick on the hours** (500, 520, 530, 2750: 14.5 to 17.4 ms): the thousand goods without a home that come back each items tick (`NO_HOME_RETURNS_PER_TICK`) with the turns' hundreds more, each read by `wantsHauling`, `bestFor` (now mostly a kept answer), `clearAside` and `passLeaves`, 3 to 5 µs each. Cutting it further means not taking back goods nothing could have changed for (a stamp of what each good's answer read), or a smaller return budget, which is a rule and needs the paired sweep.
2. **Tick 800** (26.6 ms): the path queue's budget of expansion (`PATH_NODES_PER_TICK`, 9.5 ms) and 13's items tick (7.8 ms).
3. **The new day (799)** (25.9 ms): 18's `DayPassed` 6.8 ms (renown and arrivals), 20's `DayPassed` 5.5 ms (the caravan's goods made, their rot records about half), 13's `HourPassed` 3.3 ms (`sweepForeign`).
4. **The drink search** (tick 1300): 10's tick 7.4 ms with 13's 8.8.

Pass 6 (branch `t1161-pass6`; every decision as before, world hash `d16745d7c81b0cb5` unchanged, and master's is still `d16745d7c81b0cb5` after T-1208). What the hours and the new day were (a local probe of each named tick replayed from a save, and the counts behind them):

- **The hours' items ticks** are not the thousand goods without a home coming back: no review of `noHome` happens before tick 2,520. Ticks 450 to 550 walk the save's backlog of 24,000 goods in `wants` (2,000 to 4,500 judged an items tick, nearly all without a home, until 20 are moved aside), and each hour after `sweepForeign` sends back the ~500 goods lying on a stockpile they do not belong on, judged again the next items tick. Reviews come at 2,520, 2,720 and 2,780.
- **Tick 800**'s path queue is 15 caravan searches of about 1,000 nodes each, 16,000 in all.

Cut:

- **The path queue:** an expanded node's place is read once a node, and an edge on its level reaches its far tile's place by the step (`EdgeSink`'s `dx`, `dy`), not by three divisions an edge; the path constants are module constants. Tick 800's searches replayed alone: 9.7 to 6.6 ms locally, the same paths.
- **13's goods judged on the items ticks:** a haul or dump key is asked only of an item some job names as its target (11's `targeted`, the board's target index); the counts a waiting item is compared with are read only when a waiting item comes up; `bestFor`'s kept answers are found by number, not by a string made for each good; a stockpile filter's answer is kept by stockpile and kind (`spFilterAccepts`, read by `accepts`, `belongs` and `isStored`) while no stockpile or zone is written.
- **13's tiles out of the way:** a chunk's tiles that its kind, designation, stockpiles, zones and buildings leave out of the way are kept while those stand; when its loose items change only the items on those tiles are read again, and the tests run cheapest first.
- **The new day:** a good with no job naming it skips the cancel's three key reads (the caravan's goods), and `sweepForeign`'s goods leave `noHome` in one walk.

`test/unit/t1161-pass6.test.ts` checks each against the full read.

`reference_ticks` (`REFERENCE_TICKS=3000`):

| Run | Commit | Average | Worst | Slowest ticks |
|---|---|---|---|---|
| 49340575739 | `t1161-newday` (base) | 5.05 ms | 23.7 ms | 799 23.7, 800 23.5, 500 23.3 |
| 49340581849 | `t1161-newday` (base) | 4.52 ms | 21.7 ms | 800 21.7, 500 19.9, 799 19.2 |
| 49374606561 | wip (e817d1c3) | 4.40 ms | 21.2 ms | 799 21.2, 800 19.1, 500 16.7 |
| 49374618787 | wip (e817d1c3) | 4.39 ms | 20.4 ms | 799 20.4, 800 18.6, 500 17.9 |
| 49385248827 | head, master merged in | 5.07 ms | 25.4 ms | 799 25.4, 800 20.6, 500 18.8 |

Ticks 800 and 500 fell by 2 to 5 ms on runners of the same speed; the hours after 2500 are at most 18 ms. The new day (799) did not move and is now the worst tick on every runner.

Not met: 20 ms on the slow runners (4.4 to 5.1 ms average).

Next steps, largest first:

1. **The new day (799)** (19.5 ms locally, warm, replayed from a save; profiled):
   - 20's `DayPassed` (5.1 ms): `spawnCaravan`'s goods made one by one (`createOne` 4.2 ms with its listeners, `putStacks` 2.2).
   - 13's `HourPassed` (2.9 ms): `sweepForeign` reads every item on the 275 stockpile tiles (`eachItemOn`, 1.3 ms) to find the ~500 foreign goods, then `examine`s them (1.4). A list of the goods without a home kept by the stockpile they lie on would drop the tile walk.
   - 18's `DayPassed` (2.3 ms): renown's `portableWealth` is the first after a load and builds every slot's term, then sums them in a second walk (about 2 ms under the profiler); one walk would do both. The arrivals (`arrive`, `arriveParty`) take the rest.
   - 04's tick (2.2 ms, hourly).
2. **Tick 800** (18.6 to 20.6 ms): the path queue's budget (`PATH_NODES_PER_TICK`) and 13's items tick with the foreign goods `sweepForeign` sent back.
3. **Tick 500** (16.7 to 18.8 ms): the save's backlog of 24,000 goods in `wants`.

The drink search (tick 1300, 15 to 17 ms) was left alone: T-1168 is changing which drink a dwarf picks.

Pass 7 (branch `t1161-pass7`, from master `34d77105`; every decision as before, world hash `bd4c8343281dd8ed` unchanged). The base on GitHub: `reference_ticks` 49422262771 (4.16 ms average) worst 22.6 ms at 1300 (the drink search), then 800 17.5, 799 16.9, 500 16.5; the breakdown 49424090345 on a slow runner (6.16 ms average): 1300 26.5 ms (10's tick 14, 13's 8.5), 500 24.7 (13's tick 17.5), 800 24.2 (the path queue 6.6, 13's 5.2), 799 23.6 (20's `DayPassed` 6.9, 18's 4.2, 13's `HourPassed` 2.7, 04 2.4).

Cut:

- **The caravan's goods** (20's `DayPassed`): a new good is written straight into the container it is made in (`createOne`, `fitsNew`): one `Item` write, one count and the container's contents once, not made loose and moved in. Hauling's `onChange` for a new good does only the join (a new good is in no set and no job names it), and looks at its holder only when the holder is an item.
- **The hourly sweep** (13's `HourPassed`, `sweepForeign`): the goods without a home found loose on a stockpile are kept (`foreignMaybe`, filled where `examine`, the hauling pass and `createDump` leave a good in `noHome`), and the sweep reads only those while the stockpiles' tiles stand (`store.tiles` and its change count), not every item on the 275 stockpile tiles. A changed tile set walks them all again, as before.
- **Renown's wealth** (18's `DayPassed`): `portableWealth` builds each slot's term and sums in one walk.
- **04's hourly tick**: the pressure search (`bfsHead`) reads the fluid bytes and the six neighbours inline, in `neighbors6`'s order; `contact` looks for magma contact only when magma lies beside the tile; the host's `blocksFluidAt` and `blocksFallAt` ask the building only of a tile with one.
- **The calls for patients** (11, tick 500): the board keeps the jobs that may call (`mayCall`: a summons or a health job), ascending, and `summonForPatients` reads only those in the order the full walk met them; `remove` finds a job by binary search.
- **The drink search** (10, tick 1300): the water scan reads the rows nearest the dwarf first and of each row only the tiles the best found so far leaves in reach; a barrelled drink's candidates ranked by ring, distance and id are kept for the next search from the same tile while no item, container or position changes.

`test/unit/t1161-pass7.test.ts` checks each against the full read (and `t416-drink-search-scan` the water scan against the tile-by-tile one).

Local probe (each tick replayed from a save 60 ticks before, warm, least of ten; base / branch, same hashes): 799 22.7 / 21.2 ms (20's `DayPassed` 4.6 / 4.1, 18's 2.6 / 2.0, 04's tick 2.5 / 1.6, 13's `HourPassed` 3.1 / 3.0); 1300 21.5 / 18.5 (10's tick 5.8 / 4.5); 500 20.5 / 20.6; 800 27.5 / 29.3 (the path queue 10.3 / 10.7, untouched).

On GitHub (head `6399bb34`):

| Run | What | Runner average | Slowest ticks |
|---|---|---|---|
| 49422262771 | base, `reference_ticks` 3000 | 4.16 ms | 1300 22.6, 800 17.5, 799 16.9, 500 16.5 |
| 49437168900 | pass 7, `reference_ticks` 3000 | 3.57 ms | 799 16.2, 800 15.6, 500 13.7, 2600 12.6 (1300 not among the ten) |
| 49424090345 | base, breakdown (pass 3) | 6.16 ms | 1300 26.5, 500 24.7, 800 24.2, 799 23.6 |
| 49437183987 | pass 7, breakdown (pass 3) | 4.61 ms | 800 22.1, 799 21.4, 500 16.8, 810 16.7 (1300 under 12) |

World hash `bd4c8343281dd8ed` in both `reference_ticks` runs. The drink search (1300) is gone from the slow ticks: it was the worst on every runner. Ticks 799 and 800 moved by about a tenth for the runner's speed and are now the worst.

Not met: 20 ms on slow runners (799 and 800 reach 21 to 22 ms on a 4.6 ms runner).

Next steps, largest first:

1. **Tick 800** (22.1 ms): the path queue's budget (`advance`, 6.4 ms, most of it in `forEachEdgeMemo`) and 13's items tick (4.4 ms).
2. **The new day (799)** (21.4 ms): 20's `DayPassed` 6.8 ms. Of `createOne`'s 5.8 ms under the profiler, about 2.5 ms is the entity store's `write`/`set`. A likely cause is `SortedIndexStore.set`: it splices each new index into the store's sorted list (about 25,000 items), and a reused slot lands mid-list, about 4 µs a splice in a microbenchmark. A batched or lazily merged index list in `src/core/entities.ts` would cut it; iteration order must stay ascending. 18's `DayPassed` 4.8 ms (the arrivals; `portableWealth` is now 0.5).
3. **Tick 500** (16.8 ms): 13's items tick, about 9 to 10 ms (the save's backlog of goods in `wants`; `clearAside` 2.6, `bestFor` 1.7).

Pass 8 (branch `t1161-pass8`, from pass 7 `81a53862`, master merged in; every decision as before, world hash `bd4c8343281dd8ed` unchanged, and the local probe's hashes at ticks 500, 799, 800 and 1300 unchanged after each cut). The base is pass 7's runs above.

Cut:

- **The entity store's sorted lists** (`src/core/entities.ts`, the cause pass 7 suspected, confirmed by profile): each store's index list and each kind's list of living entities are a `SortedIndexList` whose adds and removes are merged in at the next read (spliced when 32 or fewer, else sorted and merged), not spliced in at each add. Iteration stays ascending. `Item` and `Container` keep their values in an array by slot (`DenseComponentStore`), not a `Map`.
- **The path queue** (22, tick 800): the A* open set is a binary heap in typed arrays with the same comparisons (the same pops in the same order); the edge loop reads the memo's stamp and flags inline, and the eight directions from typed tables.
- **13's items tick**: `settle` compacts `wants` only between the lowest and highest good that left; the free tiles out of the way (walkable, in the area) are kept through a tick's reservations, and only a tile that would win is checked against them (`asideFreeKept`); the reservation sweep reads its jobs through 11's new `jobs.peek(id)`, without a copy.
- **Renown's terms at the load** (18, tick 799): 13 writes each item's portable term at `RENOWN_PORTABLE_CAP` at the load, so the first new day after a load does not.
- **A reequip pass** (16's `ItemCreated`, tick 800): the loops that skip an unavailable item read the kit pool less the goods a merchant, the depot, a building or a forbid holds (made once a pool; no claim or drop clears those flags).

`test/unit/t1161-pass8.test.ts` checks the lists against a model, the dense store against the map store, the compaction and the kept tiles against a fresh read, the terms after a load and `peek` against `get`; `t171-fortress-equipment` covers the reequip with each excluding flag.

On GitHub (head `81eb9c90`):

| Run | What | Runner average | Slowest ticks |
|---|---|---|---|
| 49468608271 | pass 8, `reference_ticks` 3000 | 4.65 ms | 800 19.8, 799 18.9, 500 18.8, 2600 17.7 |
| 49468611888 | pass 8, `reference_ticks` 3000 | 3.64 ms | 800 17.0, 799 13.3, 2600 13.2, 500 12.5 |
| 49468615567 | pass 8, breakdown (pass 3) | 4.26 ms | 800 16.4 (the path queue 5.0, 13's tick 4.2), 799 16.0 (20's `DayPassed` 3.8, 18's 2.9), 500 12.9 |

Met: every tick under 20 ms on these runs, the slower runner (4.65 ms average, as slow as pass 7's 4.6 ms runner, whose worst was 22.1) included. The margin at 800 is thin: an earlier head of this pass, without the last three cuts, reached 21.9 ms on a 5.2 ms runner. What is left at 800 is the path queue's budget (`advance`) and 13's items tick; at 799 the caravan's goods and the arrivals.
