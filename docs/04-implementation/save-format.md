# Save Format

**Owner:** implementation (`core/serialize.ts`, `app/save-manager.ts`) · **Depends on:** [`../01-architecture/persistence.md`](../01-architecture/persistence.md), [schemas/system-state.md](schemas/system-state.md)

## Container

All integers little-endian.

```
offset  size   field
0       4      magic "DHLM"
4       4      formatVersion (uint32) = 1
8       4      headerLength (uint32)
12      n      header: UTF-8 JSON (see below), uncompressed
12+n    4      bodyLength (uint32) of the compressed body
16+n    m      body: deflate-raw of the section stream (or raw if header.compressed == false)
```

Section stream:

```
sectionCount (uint32)
repeat: nameLength (uint16), name (UTF-8), kind (uint8: 0 JSON, 1 typed array), byteLength (uint32), bytes
```

Typed array section names carry the element type after a colon: `map.kind:u8`, `map.material:u16`, `map.flags:u16`, `map.tempOverride:i8`, `entities.positionX:i16`, `entities.positionZ:i8`, `fluids.active:u32`, `skills.level:u8` (component typed arrays are serialized inside their JSON component tables as base64 strings to keep the entity section one JSON blob; only the large per-map arrays are raw sections).

## Header JSON

```json
{
  "formatVersion": 1, "gameVersion": "1.0.0", "seed": "…", "fortress": "Emberhall",
  "calendar": { "tick": 123456, "year": 2, "season": 1, "day": 12 },
  "contentHash": "sha256-…", "compressed": true,
  "population": 23, "wealth": 18450, "playTimeSeconds": 5400,
  "thumbnail": { "cols": 48, "rows": 27, "cells": "…base64 of glyph,fg,bg triples…" },
  "kind": "manual" | "auto" | "snapshot" | "final",
  "testing": true,
  "end": "fell" | "retired" | "abandoned",
  "release": 1798810390
}
```

`testing` is present, and `true`, only for a fortress started in the embark's testing mode (02 § Testing mode); the Load screen marks its row "(testing)".

`end` is present only in a final save: how its fortress ended (the hall fell silent, it retired, or it was abandoned). The Load screen's Finished row says it ("fell in Year 4 (view only)") and the view-only status line names it; a final save without it reads "fell" when its population is 0 and "retired" otherwise.

### Releases

`release` says which release of the site wrote the save: a number that goes up with each. It is the time, in unix seconds, of the last commit on `master`'s first-parent line that changes `src/`, the content included (`scripts/release-number.mjs`). It is not the time of the build: two builds of the same source have the same number and are the same to the byte, and a deployment that changes only documents or the daily page makes no page old.

- A page refuses a save whose `release` is higher than its own, before it reads the body, and keeps it in its store ([`../01-architecture/persistence.md`](../01-architecture/persistence.md) § A page left open over a release).
- A save without `release` opens as it always did, and so does one of the same or a lower number.
- **Only the site's build has a number.** Its workflow (`.github/workflows/pages.yml`) gives it in `DEEPHOLM_RELEASE`. Any other build (the development server, `npm run build` at home, with or without git or local changes) has none: it writes no `release` and refuses no save for one, so nobody is shut out from saves of their own, whichever commit they go back to, and the site opens theirs. The price is that such a build may read only part of a later save, as every page did before the number. A fork that publishes with the workflow has numbers by its own commits.
- The page names its release in its HTML, `<meta name="release" content="…">`, for the pages left open from earlier ones.
- The number holds nothing of the player or of the machine: it is the date of a public commit.

## Sections (in order)

| Name | Kind | Contents |
|---|---|---|
| `world` | JSON | `WorldMap`, chosen `regionId`, `mapSize { w, h, d }`, `arrival`, `LocalMapSpec` |
| `map.kind` … `map.tempOverride` | typed | the six grids |
| `map.buildingAt` | JSON | `[tile, entityId][]` |
| `map.chunkFluidCounts` | typed `u16` | per chunk |
| `entities` | JSON | `EntityStoreState` (`alive`, `generation`, `free` list in pop order, `positionX/Y/Z` with `positionZ = -1` for slots without `Position`, component tables `[slot, value]` by name; typed arrays base64) |
| `fortress` | JSON | `FortressState` |
| `calendar` | JSON | `{ tick, isDaylight }` |
| `rng` | JSON | `{ streamId: [s0,s1,s2,s3] }` for every stream |
| `systems` | JSON | `{ id: { stateVersion, state } }` for every system; typed arrays inside are base64 with a `"$type"` marker. System 15 saves pending initial or hourly recomputation in `hourlyDue`, so a fresh embark save continues its first morale tick exactly |
| `commandLog` | JSON | current season's entries |
| `queues` | JSON | pending `{ events, commands }` |
| `ui` | JSON | `UiState` ([schemas/system-state.md](schemas/system-state.md)): the log tail's lines carry their merge count, category, focus, subject, string key, a standing alert's days in a row and the creatures they name by name, each optional, absent in an older save |

### Command diagnostics

Command history and the command payload in a pending `CommandRejected` preserve
the handler's result while replacing unsupported values recursively with plain
diagnostic records. Non-finite numbers use `{ "$invalid": "NaN" }`,
`{ "$invalid": "Infinity" }` or `{ "$invalid": "-Infinity" }`; functions and
symbols use their type name. A bigint uses `{ "$invalid": "bigint", "value": "12" }`
with its decimal value. Other unsupported objects use `object`, a back-reference
to an ancestor uses `circular`, an accessor uses `accessor` without evaluating
it, and a payload that cannot be inspected uses `unreadable`. Supported typed
arrays, Maps and Sets retain their ordinary serialization forms; shared objects
are not circular unless they refer back to an ancestor. Diagnostic markers
remain plain records on load. Valid command entries retain exactly their existing
encoding. The general serializer still rejects non-finite or unsupported
simulation state outside command diagnostics.

## Serialization helpers

```
serializeValue(v): typed array → { "$type": "u8"|"u16"|"i8"|"i16"|"u32"|"i32", "$b64": base64 }; Map → sorted [k, v][] ; Set → sorted array; plain objects and arrays recursively
deserializeValue: inverse; `$type` objects become typed arrays
```

Entity ids are written as numbers with generation. Content references are written as string ids: every component field typed `Idx<…>` is converted through `registry.idOf` on save and `registry.indexOf` on load. The set of component id fields is parsed by `scripts/parse-id-fields.mjs` directly from `schemas/components.md` (handling nested records and `Foo[]` arrays) into `src/core/id-fields.ts` (enforced by unit tests). Only component fields are converted (system states and map grids retain their numeric indices). In component id fields, index 0 is serialized as `null`. On load, if an `orString` field (such as `WorkOrder.materialFilter`) holds a string that does not match an id in its table, it remains a plain string. A field whose negative number names a row of another table, listed by hand in `NEGATED_ID_FIELDS` (only `WorkOrder.recipe`, a study order's, § Versions), writes that row's id after a prefix (`study:ws_kiln`) and reads it back to the negative number. The referenced content string ids collected from these component fields supply the set checked by the content soft match on load (D-026, D-080).

## Load procedure

1. Read magic and versions; refuse if `formatVersion > supported`.
2. Parse header; refuse if `release` is higher than the page's (§ Releases); check `contentHash`; on mismatch run the soft match over referenced content ids (`checkContent(header, content, referencedIds)`); if any is missing from the registry, fail with the sorted list (the error's, for the console; the player reads that the save is from a newer version).
3. Inflate the body; parse sections into a map by name.
4. Construct `Map3D` from `world.mapSize`; restore the six grids, `map.buildingAt`, and `map.chunkFluidCounts`.
5. Construct `HeadlessGame` / `World` with the seed, map, and spec, with deferred labels (`deferLabels: true`) and load bootstrap (`loading: true`). Initialize readers, services and registrations without embark arrival or initial populations and their map side effects. Cavern monsters and spider webs come from the saved entities, grids and system state, not another initial spawn pass.
6. Restore entities (`EntityStore` slots, generations, `free` list, component tables). A positional array shorter than its table grows with zeros: `Skills.level` and `xp`, and `Labors.enabled`, so a skill added since the save stands at 0 and a labor added since the save is off for that save's dwarves.
7. Restore `fortress` state and `calendar` (`tick` and `isDaylight`).
8. Restore RNG stream states.
9. For each system in order, call `deserialize(state)` with migration from `stateVersion` to current. (System 03 restores `pendingMoves` and `producerCurrent`; 11 restores `ticked` and reconnects producers and 13 if set, and overwrites only the saved part of `laborPriorities`, so a labor added since the save stands at the default priority). Restore `game.arrival`.
10. Rebuild-on-load:
    - During 13's deserialization, recount stock totals, available units, material classes and quality tiers once from restored items, preserving the saved dirty-type queue. Valid counts are unchanged; stale counts in older saves are repaired. The item wealth and the built buildings' (`ItemsState.wealthCached`, `buildingWealth`) are recounted there too, at this build's values (14's `value(id)` for each building), so a save made before a row's value changed loads with today's sum; a same-build save gives the saved sums. `wealthLastEmitted` stays as saved, so the next `WealthChanged` reports the step (T-1452).
    - Rebuild spatial buckets (`game.spatial.rebuild()`) from restored entity positions.
    - Run full map relabel / connectivity rebuild (`game.pathing.connectivity.rebuildAll()`). If `systems[22].state.pendingConnectivity` is present, restore its saved local labels, component counts and outgoing portals over the rebuilt labels, reconstruct global labels and mark its saved dirty chunks for the normal tick pass. This preserves the command boundary of a paused save without advancing connectivity while saving or loading; clean saves and older saves use the ordinary full rebuild.
    - System 03's `pendingTerrain` carries sorted changed and discovered tile batches and the levels awaiting relighting. Restore them for the next normal terrain flush without emitting notifications, recomputing light or advancing a tick during save or load. Older saves without this field have an empty pending batch.
    - Restore 22's pathfinder requests, searches, and walks (`pathfinder.loadState`, `movement.loadState`).
    - Restore `commandLog` and pending `queues` (`events` and `commands`).
11. Restore `UiState`; start paused.

## Optional fields

`formatVersion` stays 1 and every `stateVersion` stays 1 while content and systems grow. A new component field or state field is optional, and absent means none, as `threatThrottles` and `Hostile.retreat` do. A system with no saved entry keeps its initial state (`World.deserializeSystems` skips it). Components are saved by table, so a new component needs no code. New rows keep old numbers valid ([content-pipeline.md](../01-architecture/content-pipeline.md) § Saves and content), so they need no migration. A change that adds a field to a saved component or state adds an old-save test. `WorkshopsState.studies` is such a field: a save with none knows every workshop and recipe, as every save from before the Four Benches does (12 § Studies), and a study order's negative `recipe` names a study row by number. The save writes such a `recipe` as the study's trial recipe id, `study:` and the study id (`study:ws_kiln`), and the load reads it back to the negative number; the content soft match checks the study id against `studies`, and refuses a save naming a study the content no longer has (T-1234). `Building.held` (the items a building with wants holds) and `Item.stuffing` (a bedding's or pillow's stuffing) are such fields: absent, a building holds nothing and an item has no stuffing (14 § Building wants, 12 § Operation). So are `Building.dryDays`, `Building.burnDays`, `BuildingsState.rackDay`, `MaterialsState.smoke`, `ActiveThought.detail`, `TerrainState.craterTiles`, `DwarvesState.craterEntered` and the trade session's `starSteelAsked`: absent, a rack's items have dried no days, a stand's candle has burned none, the day's weather is read from 06 at the next `DayPassed`, no workshop is smoky, a thought's text names its plain word, the map has no crater, no dwarf has stood in one, and no merchant has asked about star steel (14 § The drying rack, 05 § Smoke, 03 § State, 10 § Movement, 20 § The session). `TerrainState.iceCut`, `MaterialsState.iceBuilt`, `iceDayDue` and `iceMeltedDay`, and the fortress's `igniteConfirmed` are such fields too: absent, no cut ice waits, no ice construction stands, and the first fire has not been confirmed (03 § Ice harvesting, 05 § Ice constructions, 03 § Setting a fire). `Item.compostAt`, `Crop.fertilized`, `Patient.washed`, `Patient.noDressingAlerted` and `Tame.noDressingAlerted` are such fields as well: absent, an item on a compost heap has no count yet and starts one at the next hour, a crop was planted without fertilizer, a patient is not washed, and no `NoDressing` alert was raised for it (or for the animal), so a patient or a fortress animal of an older save bleeding with no dressing is warned at its next update (13 § The compost heap, 07 § Fertilizer, 17 § Patients and hospitals, § Player-facing behavior). So are a legend kill's `species` and `child` (system 24's `kills`) and the legend record's `killDoers`: absent, the legend knows a kill's doer by its name alone (24 § The legend record). So are system 24's `lost`, `deathDay` and `blackDay` and the legend record's `dwarvesLost`: absent, the journal has counted no dead (it writes them only once a fortress dwarf has died), and the record has no `Dwarves lost` line and no black day (24 § The legend record). So is `DwarvesState.whim`: absent, the season has no whim to judge (10 § The Thane's whim); a save from before it draws its first whim at the next `SeasonChanged`, on the `10.whims` stream, which an older save's `rng` section does not hold and which starts from its seed. So are `Personality.likes` and `MoraleState.welcomed`: absent, a dwarf likes nothing and no masterwork or relic has come into the fortress yet (15 § Likes); a dwarf who arrives after such a load draws its likes on the `10.likes` stream, which starts from its seed. 21's season roll (T-652) is derived from the world seed, the year and the season and saved nowhere, so 21's saved state is unchanged and a save from before it loads as it was; from its next season it meets the derived roll, and its plans, still on 21's saved stream, draw on from that stream's saved state. `Zone.number` and `Building.number` are such fields too, with a default that is not none: absent, a zone or building is numbered at load, after the highest number of its type, in slot order, so an older save keeps the numbers it showed (14 § Names and numbers). The `world` section's `WorldMap.ruins` is such a field too: absent, no fortress has ended on the world (02 § Ruins); each ruin holds the tiles its fortress changed, packed, and at most `RUIN_ITEMS_MAX` items, not the map. `CombatState.sessionEnds` and `reequipPhase` and `FluidsState.touched` are such fields (T-1448, T-1449): absent, no member of a squad at drill waits for its next session (each may start one at the next tick, as every load did before), the day refresh of squad gear falls on the days whose index is a multiple of `REEQUIP_CHECK_DAYS`, and no chunk waits for 04's next `FluidsChanged` (16 § State, 04 § State). A save from before them plays on from its load as such a load always did; a save made since carries them, so its load plays on as the unbroken game. `ThreatsState.cavernMonsters` is such a field (T-1450): each living cavern monster's cavern, lair and return clock in the order they spawned; absent, 18 rebuilds them from the `Hostile` components as every load did before (in slot order, the cavern from the level each stands on, the clock at 0).

## Migration

Each system keeps `migrations: Record<number, (old) => new>`; `deserialize` applies them in sequence from the saved `stateVersion`. Core migrations live in `core/serialize.ts`. A migration never reads other systems' state. Saves of earlier versions are kept in `test/fixtures/old-saves/` and loaded and played in CI ([testing-strategy.md](../process/testing-strategy.md) § Old saves).

The header's play time is simulated time since embark at 1×: `(tick − embarkTick) / SIM_TICKS_PER_SECOND`. The thumbnail is 48×27 map cells around the wagon at its z-level (map centre and z 32 without one). Its base64 payload is ten bytes per cell: `u16` glyph, `i32` foreground, `i32` background, all little-endian.

## Snapshots and ids

Save ids: `manual-<unixMs>`, `auto-<year>-<season>` (`auto-<year>-<season>-2` and on while a save of another hall, by seed or name, or of a later release has it), `snapshot-<n>` (n = 0..3 rolling, written on `SeasonChanged` after the autosave; a slot that holds a later release's is passed over for the next number), `final-<fortressSlug>` (`final-<fortressSlug>-2` and on when a legend or a save has it: an earlier hall of that name, or the same one resumed and ended again). The Load screen groups by kind. Deleting the four `snapshot-*` entries happens only by rolling; the player deletes manual saves explicitly.

## Export file

`<fortress-slug>-y<year>-<season>-d<day>.deepholm` (the season from 0, the day of it from 1) is the container above, unchanged. Import validates and stores it as `manual-<unixMs>`, unchanged; the store lists an `auto` or `snapshot` header under such an id as `manual`.

## Size estimate

Standard map: grids 3.5 MB raw; entities at year 3 ≈ 2.5 MB JSON; systems ≈ 0.5 MB; deflated total ≈ 1.5 MB. Measured on the reference fortress (year 3, 80 dwarves, 27,428 entities, 2026-12-22): grids 3.5 MB, entities 7.0 MB (about 257 bytes an entity, most of them items), systems 0.95 MB, 11.55 MB raw and 442 KB deflated, within [performance-budget.md](../01-architecture/performance-budget.md) § Memory budget's 16 MB (T-1454).
