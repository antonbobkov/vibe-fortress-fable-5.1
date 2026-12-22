# T-1435 — 14's reader reads every building or zone per call (byType, hearthHallTiles, zonesAt): 0.3–1.2 ms a tick charged to 08, 10, 11 and 15

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** S · **Needs:** — · **Status:** open

## Why

Three of 14's reader calls work out their answer from scratch on every call. Other systems call them per creature, per move or per producer run, every tick:

- **`byType(type)`** is `buildings.all().filter((id) => buildings.typeIdOf(id) === type)` (`src/systems/buildings/reader.ts`): every building, every call.
- **`hearthHallTiles()`** (`rooms.ts`) reads `roomZones()`: every `C.Room` entity, mapped and sorted. Then it reads `room(zoneId)` for each, or builds the 5×5 around the hearth, and returns a fresh array every call.
- **`zonesAt(tile)`** (`zones.ts`) walks every zone of the fortress to find meeting areas over the tile, for each call.

None of them changes between building, zone or room changes. They are asked thousands of times a tick. CPU profiles of the audit (local, each save loaded, 200 ticks, then the timed ticks profiled; ms a tick, total time under each call):

| Fortress | `byType` | `hearthHallTiles` | `zonesAt` | Who pays |
|---|---|---|---|---|
| Furniture fixture (80 dwarves, 600 buildings) | 0.20 | 0.17 | 0.09 | 11 (animals producer `workshopTile` 0.07, foraging producer 0.05), 15's handler (statues 0.05), 10 (`idleGoal` 0.07–0.09, `moved` → `zonesAt` 0.07), 08 (tame `grazeGround`/`ambleAnchor` 0.06) |
| Reference fortress | 0.19 | 0.07 | 0.10 | the same |
| Year-6 siege save (78 dwarves, 405 buildings) | 0.46 | **0.71** | 0.10 | 10 (its urgent-job check under the alert: 11's `shelterInside` asks 19's `retreatTile` and 10's `shelterArea`, each reading the hall, for every dwarf every tick: 0.59), 08 (`hearthSpot` from `clubSpot`/`catsCorner`) |
| Three-year p4-1, day 300 (80 dwarves) | 0.41 | 0.09 | 0.09 | 08 (`hearthSpot` 0.31 of 08's 1.0) |

System 08 (animals) is the one this most holds over its 0.80 ms. On GitHub (run 51097649227), 08 measures 1.27–1.32 ms on the siege save and 0.84 ms (mean) to 0.95 ms (worst four-week window) in year 3 of three-year seed p4-1. About a third of that is these calls. The tame animals' stand-tile choice (`standTile` → `clubSpot`/`catsCorner` → `hearthSpot`) calls `byType` for every tame animal that thinks. 08's other large cost is `nearestDwarf`'s radius query per animal that thinks (`spatial.inRadius`: 0.59 ms a tick locally in the siege, 0.09–0.13 on the fixtures). It is the same shape as 16's threat scan (T-NEW `perf-16-combat-threat-scan-and-squads`) and could share its fix.

## What to do

1. `byType`: keep an index of buildings by type in the building store (all states, as `byType` returns them now), kept on create and remove. Return the stored ascending list instead of filtering every building.
2. `hearthHallTiles`, `hearthHallTier`, `roomZones`: remember the answer until the Room, Zone or Building revision changes (`entities.revision(C.Room)` etc., as `activityTargets` in 10 already does). Hand out the kept array if no caller changes it (check them), else a copy of it, which is still far cheaper.
3. `zonesAt`: keep the meeting areas' ids in a list of their own, or index meeting-area tiles in a map. A tile with no meeting area then costs one lookup.
4. 08's `hearthSpot`: with 1 to 3 the call is cheap. If 08 is still over, cache the spot per animal until the revision changes.
5. Each answer must stay the same (ascending ids, the same tiles). The world hash of the played and furniture fixtures over 2,000 ticks must not change.

## Evidence

- Probe and profiles: branch `t-perf-alloc-probe` (not for master), `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=profile PROBE_SAVE=<fixture or save>`. The three-year saves come from the audit's GitHub run 51097649227 (artifact `perf`, `perf-alloc/three-years-*.deepholm`, kept 14 days).
- Local figures are on a shared i5-9400F, about 1.3–1.7x a GitHub runner's.

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` (§ Interfaces, reader), `docs/01-architecture/performance-budget.md` (14's row: "Only rooms whose zone or tiles changed").

## Tests

- A unit test that `byType` and `hearthHallTiles` give the same lists as the scan they replace, before and after a building is placed, built and removed, and a room zone is drawn and deleted.

## Decision

- **Kept by revision, not by create and remove hooks** (2026-12-22, t-1435-readers). Each kept answer is rebuilt when the entity store's revision of `Building`, `Room` or `Zone` moves, the way `byTag`, `withWants`, `roomOf` and `bedroomOf` are already kept. The revision moves on every write, create and destroy of the component, a save's load included, whoever makes it, so no path that adds or takes a building or zone (14's own, 13's holds, 18's breakers, a load) can leave an index stale. Writes are rare: on the furniture fixture and the Year-6 siege no `Building`, `Room` or `Zone` was written in 300 ticks, so each answer is found once and read from then on. A hook on create and remove would also need every other writer and the load to keep it, for no gain.
- **`byType`** groups every building by its type's id in one pass (`BuildingStore.byType`), in `all()` order and every state, as the filter did. The reader's `wagon()` reads it too (the same first-in-slot-order answer).
- **The hearth hall** (`RoomStore.hearthHall`): the first `hearth_hall` zone with its requirements met (its id and tiles), else the 5×5 around the built hearth, kept while the `Room`, `Zone` and `Building` revisions and the hearth's id stand. `hearthHallTier` reads the zone's room tier as before, and scores the 5×5 stand-in on each call as before (it reads terrain and items, which no revision here covers). `roomZones` is kept on the `Room` revision.
- **`zonesAt`**: the meeting areas' ids by tile, kept on the `Zone` revision; a tile with none costs a map lookup.
- **Fresh arrays still**: every answer is a copy (the reader's contract, and several callers keep or change what they get); a copy of a short list is far cheaper than the scan.
- **08's `hearthSpot`** (step 4): not cached; see Progress for the measured 08 after 1 to 3.
