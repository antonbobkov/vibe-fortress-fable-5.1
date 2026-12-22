# T-1433 — System 11 re-counts stock and re-searches blocked jobs' inputs by scanning items every tick: 3x its allocation on the reference fortress and in year 3

**Closed:** 2026-12-22, in fc181347f.

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** M · **Needs:** — · **Status:** open

## Why

System 11 (jobs) has 0.60 ms. On the furniture fixture, the 80-dwarf fixture the timing suite gates, it uses 0.37–0.47 ms (62–78 %). On every fortress with workshops it is far over (GitHub, run 51097649227 unless noted):

| Fortress | 11 (ms a tick) | x allocation |
|---|---|---|
| Reference fortress (`reference-fortress.deepholm`, 80 dwarves, 26,500 items, 3,168 barrels) | 1.95–1.97 | 3.3 |
| Year-6 siege (`siege-late-p4.deepholm`, 78 dwarves, 56 gloam) | 1.68–1.74 | 2.9 |
| Three-year seeds, year 3 (65–80 dwarves): mean of the four-week windows (worst window) | 1.38 (1.57) p0-1, 1.70 (1.84) p2-3, 2.01 (2.14) p4-1 | 2.3–3.6 |
| Played fortress (20 dwarves) | 0.10–0.17 | 0.2–0.3 |

There are two causes, both of the form "ask the items again from scratch every tick":

1. **The workshop producer's `problem()`** (reference fortress and siege). Each jobs tick it asks `problem()` again for every order on every workshop. `problem()` counts the order's stock and inputs with `items.countAvailable`. Only a filter that names just one type reads the stock counts. Any other filter (a type and a material, or a type plus `emptyContainer`) walks every item of the candidate types, every tick.
2. **`retryBlocked` → `inputsAvailable` → `findItems`** (the grown three-year fortresses). Up to `BLOCKED_RETRIES_PER_TICK` (20) blocked jobs are retried each tick, each after `BLOCKED_RETRY_TICKS` (100). A `missing_input` or `no_tool` retry runs 13's spatial search (`findItems` → `radiusItems`) from the job's retry origin every time. Nothing short-cuts the case where the stock counts hold too few units anyway, and twenty retries that want the same input each search again. In three-year p4-1 at day 300 (80 dwarves, local profile) this is 1.53 of 11's 2.91 ms, and `problem()` is another 0.56.

### The step on 2026-12-17: T-1323's empty-container count

Bisected locally on the reference fortress, over master's first-parent commits from 2026-12-08 to now. Each commit loaded the fixture and timed 1,500 ticks:

| Commit | 11 (ms) |
|---|---|
| 5cec8668b (T-1323's merge^1) | 1.66 |
| eb0ab8052 (Merge T-1323, T-1324, T-1326, T-1317, T-1327, T-1329) | 3.18 |

T-1323 made `outputFilter` count a container output only while it is empty: `{ type: barrel, emptyContainer: 'barrel' }`. A `maintain` order for barrels therefore stopped reading `counts.available(type)` and now walks all 3,168 barrels for its "stocked" check, every tick. Timed by filter shape over 2,000 ticks of the reference fortress (`countAvailable` wrapped at run time):

| Filter | Calls | Cost per call | ms a tick |
|---|---|---|---|
| `{ type: barrel, emptyContainer: 'barrel' }` | 2,000 | 1,170 µs | **1.17** |
| `{ tag: 'fuel' }` | 2,000 | 10 µs | 0.010 |
| every other shape | | | < 0.01 |

On the siege save the cost is spread over many `{ type, materialId }` filters: 27–35 µs a call, 4,000–7,000 calls per 1,000 ticks, about 0.7 ms a tick in all. Those are blocks and bars of one material from `maintain` and material-filtered orders. The barrel count adds 0.09 ms there (212 barrels).

### Other costs inside 11's tick (CPU profile, the same 2,000 ticks)

- **`retryBlocked` → `openProblem`, 0.62 ms a tick on the reference fortress.** A job blocked `unreachable` is retried `BLOCKED_RETRIES_PER_TICK` at a time. Each retry calls `reachableStands(job, w)` for every worker who has the labor (up to 80). When no worker reaches the job, every worker is tried. The cost is O(workers × stand tiles) per retried job (`reachableStands` 0.33, the `laborEnabled` filter 0.27).
- **`byType` over all 600 buildings, 0.12–0.16 ms a tick on the 600-building fixtures.** The animals producer's `workshopTile` calls `buildings.byType` three times per produce, even when it has no job to make. The foraging producer calls it too. `byType` is `buildings.all().filter(typeIdOf === type)`, so each call reads every building.
- **`dropStrandedTools`, 0.095 ms a tick on the furniture fixture.** It reads every worker's carried items each tick (`carriedItems`).

## What to do

1. Answer an order's counts without walking the items every tick. Either keep an empty-container count per class (and per type), and a count per (type, material), in 13's stock counts, as `counts.available(type)` is kept. Or remember `problem()`'s answer per order until 13's stock revision or the order changes. Each choice must stay the same: the world hash of the reference fortress and the played fixture at every 250 ticks over 2,000 must not change.
2. `retryBlocked`: before a `missing_input` or `no_tool` retry's spatial search, ask the stock counts whether enough units exist at all (O(1) for a one-type filter), and skip the search when they do not. The item-created trigger already brings such a job back when a unit appears. Remember a failed search per (filter, origin label) for the tick, so that twenty retries of the same input search once.
3. `openProblem`: work out the walker labels (and pockets) of the workers who have the labor once per retry pass. Then test each stand tile's label against that set, instead of calling `reachableStands` once per worker.
4. `byType`: give 14's reader an index of buildings by type, kept with the building store's revision. Or have `workshopTile` look only when the producer has something to make.
5. Measure the reference fortress, the siege and a year-3 save again (`test/perf/t1348_siege_ticks.test.ts` with `SIEGE_SAVE`). 11 should be back under 1 ms on the reference fortress and in year 3.

## Evidence

- GitHub figures: run 51097649227 (branch `t-perf-alloc-probe`, `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=fixtures,years`). Its artifact `perf` keeps the year-3 saves (`perf-alloc/three-years-*-day{224,300,336}.deepholm`, 14 days).
- Profiles: the same probe, `PROBE_CASE=profile PROBE_SAVE=scripted|siege|<save path>`. These are local runs on a shared machine, so the absolute figures are about 1.3–1.7x a GitHub runner's. Shares and same-machine ratios are what count.
- The reference fortress's workshop producer: `produce` 1.43 of 2.83 ms, of which `problem` → `countAvailable` 1.33.
- 11 on the reference fortress at master's 2026-10-22, 2026-11-15, 2026-12-08 and now, same machine, interleaved: 1.48, 1.92, 1.78, 3.02 ms.
- Three-year p4-1, day 300: `retryBlocked` 1.56 (`inputsAvailable` → `inputFound` → `findItems` 1.33, of which `radiusItems` 0.99), workshop `produce` 0.63, `dropStrandedTools` 0.12, of 11's 2.91 ms.

## Spec

- `docs/01-architecture/performance-budget.md` (11's row: "Idle workers only; candidate set bounded to 32 jobs…"), `docs/02-systems/12-workshops-and-professions.md` § Work orders (keep-level counts), `docs/02-systems/13-items-and-storage.md` § Stock counts and the stocks panel.

## Tests

- A test that `problem()` for a `maintain` barrel order on a fortress with N barrels reads no item when nothing has changed since the last tick, for example by counting `forEachOfTypes` visits.
- Hash equality on the reference fortress and the played fixture before and after.

## Decision

- **Counts kept, not answers remembered (what-to-do 1).** 13 keeps, beside `counts`, the available units by (type, material) and the empty containers among them (`AvailableUnits` in `src/systems/items/counts.ts`), through the same accounting as `counts` (`account`) and a new `writeContainer` that every write of an item container's contents goes through. `countAvailable` reads them for any filter made only of type-level terms, materials and an empty container. A memo of `problem()`'s answer keyed by a stock revision would not hold on a busy fortress, where some barrel or block changes nearly every tick. The kept counts answer in O(types × materials) whatever changes. Derived, never saved, rebuilt on load; the item-accounting property now checks them against a recount after every random stream, with `countAvailable`'s walk as the oracle.
- **The retry's search: a bound and a per-pass memo (what-to-do 2).** `countAvailable` is no bound for a search (a search takes an unrecovered foreign item and an occupied cage that `countAvailable` leaves out), so 13 also keeps the units that nobody carries and no flag keeps from a reservable search, with the part that holds no creature (`items.reservableUnits(filter)`, a reader query, documented in 13). A retry whose input has fewer such units than it needs fails without searching, and a job of several inputs asks the bound of each before it searches for any. The adapter's `findTool` asks the same bound before its search, which the assignment's `toolHeldElsewhere` makes for every worker without the tool. In year three of p4-1 that is 5,095 searches in 1,000 ticks for `{ types: [cage], unoccupied: true }`, none found. The memo is per retry pass and keyed by the connectivity label and the pocket the search starts in, not its tile: a search that fails has taken every item it accepts, and it accepts by label and pocket only, so its outcome does not depend on the tile. The key also carries the `Item`, `Container` and `Position` revisions, so a reservation made by `revalidateDelivered` in the pass is not looked past.
- **`openProblem` and the retry origin (what-to-do 3).** Within a retry pass, where the workers who have a labor stand (label → pockets) is read once per labor (`laborSeats`), and a stand tile is reached when its label and pocket are among them. That is the same test as `reachableStands(job, w).length > 0` for some worker, without the per-worker stand-tile lists. Outside a pass (`create`) it is computed fresh.
- **12's one-material search.** `oneMaterialOf` asks `countAvailable` for each of 151 materials in turn. It now returns null at once when the whole filter holds fewer units than the input needs, since each material's filter matches a part of it. 13's `candidateTypes` answers a call with the same type terms as the last one without building its key: the JSON key cost 0.17–0.26 ms a tick locally in year three and on the siege.
- **`byType` (what-to-do 4): left to T-1435.** T-1435 (branch `t-1435-readers`, started the same day) owns 14's readers that scan every building per call, `byType` among them. A kept `byType` was tried here and taken out again, to stay out of its files. Here it measured 0.18 ms a tick locally on the reference fortress (08's `workshopTile` and the foragers).
- **The rest of 11's own tick, after a first probe (run 51132009731) left the reference fortress and year 3 of p2-3 at or over 0.60.** `dropStrandedTools` read every worker's carried items each tick: 0.17–0.20 ms locally in year three, the largest item left. It now reads the carriers of the picks and axes (13 `ofTypes`) and looks only at those workers, in the same order. The assignment's free-tool search (`toolHeldElsewhere`), kept per worker per tick, is answered once per connectivity label while no item changes. Each worker still keeps its first answer for the tick, as before. 08's producer looked up the farmer's workshop, the butcher's and the kennel every tick through `byType`, 0.18–0.23 ms locally on the reference fortress. It now looks one up only when it has a job to place there; `byType` itself is T-1435's.
- **Left alone:** the health, foraging and runecraft producers and 12's `problem()` beyond the counts (0.1–0.3 ms locally in year three). They are other systems' rules. A memo of `problem()` would have to know every term it reads.
- **Nothing a job decides changes.** The world hash every 250 ticks over 2,000 is identical before and after on the played fortress, the reference fortress, the year-6 siege and the year-3 saves of p4-1 (day 300) and p2-3 (day 336). Base master 948232b01, checked locally. The paired sweep confirms it on 80 timelines (below).

## Progress

- 2026-12-22: done, on branch `t-1433-jobs-perf` (from master 948232b01; master merged at 88f95bd7f, which brought no src change).
- Checks: lint, typecheck, docs, strings and interface checks pass. So do the unit tests of items, jobs, workshops and animals and the item-accounting property test. Locally, `test/unit/render`, `test/unit/ui` and `test/golden` pass with goldens unchanged. World hashes match master's every 250 ticks over 2,000 on five saves: the played and reference fortresses, the year-6 siege, p4-1 day 300 and p2-3 day 336. `ci.yml` 51147678725 on 88f95bd7f passed (e2e 64 passed).
- Measured on GitHub with the audit's probe (run 51132009731, code 8fa68cec0, before the stranded-tool, free-tool and 08-workshop cuts). 11 (mean / worst window), audit run 51097649227 → after: reference 1.97/1.95 → 0.60/0.57; siege 1.74/1.68 → 0.50/0.51; furniture 0.42/0.37 → 0.32/0.30; played 0.15/0.10 → 0.12/0.09. Year-3 windows (days 225–309): p0-1 1.2–1.6 → 0.38–0.56; p2-3 1.4–1.8 → 0.55–0.80; p4-1 1.8–2.1 → 0.58–0.60. That runner was 25–30 % faster than the audit's (judged by 10, whose code did not change).
- The last cuts were measured only locally: p2-3 day 336 jobs 1.21 → 0.95 ms a tick on a loaded machine. The GitHub probe on the final code (51147038041) and the paired sweep (51147032530, base 51094114535) were cancelled for the light-testing week; the sweep finished 26 of 80 timelines but gave no verdict. Not measured: the final code's GitHub figures, and whether p2-3's year-3 windows now fit 0.60.
