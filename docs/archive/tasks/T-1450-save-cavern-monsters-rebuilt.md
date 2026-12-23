# T-1450 — 18 rebuilds its cavern monsters at a load: another order, their cavern from where they stand, their return clock at zero

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 3 · **Severity:** major (breaks the save round-trip contract in every fortress with awake cavern monsters; a monster that came up from a deeper cavern loads as one of cavern 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

`ThreatsSystem.monsterInfo` (`src/systems/threats/index.ts`) holds each cavern monster's `tier` (its cavern), `lairTile` and `noTargetTicks`. It is not saved. `deserialize` rebuilds it from the `Hostile` components with role `cavern_monster`, so three things change at every load:

- **The order.** `stepCavernMonsters` (`caverns.ts`) walks the map in insertion order, which is the order the monsters spawned. The rebuilt map is in entity-slot order. A monster's wander draws a tile on 18's stream (`pickRandomCavernTileInBand`), so after a load the monsters draw in another order and walk to other tiles. Their moves also come in another order in `EntitiesMoved`, which 03 keeps in its saved `pendingMoves`.
- **The cavern.** `tier` is taken from the level the monster stands on (`cavernAt(pos.z)`), or 1 when that is no cavern. A monster of cavern 2 or 3 that has come up a breach corridor after a dwarf, or stands outside its band for any reason, loads as a monster of whatever cavern it is in, or of cavern 1. It then wanders and returns to that band, not its own (18 § Cavern monsters: "they return to the cavern when no target is found").
- **The return clock.** `noTargetTicks` starts again at 0, so a monster outside its band that had nearly given up waits another `CAVE_RETURN_TICKS` (600) before it goes home. `lairTile` becomes the tile it stands on; only a tomb guardian's is kept (from `Hostile.home`).

In the three-year probe this broke 7 of the 161 saves, all late (year 3 of `p0-3` and `p4-1`), when the caverns are open and their monsters have been respawned into recycled slots. The first difference is the order of two `cave_crawler` moves in one `EntitiesMoved` (`p0-3`, saved at 302400: tick 302415, `385876547` and `318767274`, both moved from `stepCavernMonsters`). From there 18's stream parts, and within 100 to 200 ticks dwarves stand on other tiles.

## Reproduction

`SAVE_AUDIT_TRACE_SEED=p0-3 SAVE_AUDIT_TRACE_AT=302400 SAVE_AUDIT_TRACE_IDS=385876547,318767274 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_trace.test.ts` (about ten minutes locally): plays `three-years-p0-3` with the probe's steps, saves and loads at tick 302400, and runs the load beside the unbroken game. It prints `diverged at 302416` (03's `pendingMoves[8]`) and the first event that differs: the `EntitiesMoved` of tick 302415, where the unbroken game moves `385876547` before `318767274` and the load moves them the other way round, both from `stepCavernMonsters` (the stacks are printed for the two ids).

## What to do

- Save the map: `ThreatsState.cavernMonsters?: [EntityId, tier, lairTile, noTargetTicks][]` in its own order (the spawn order); absent in an older save means rebuild it as today. The species is the creature's own and need not be saved.
- Or walk the monsters in a fixed order (ascending id, or `entities.with(C.Hostile)` order) and keep `tier` and `noTargetTicks` on the `Hostile` component as optional fields. That changes the unbroken game's order too, so it moves every run with cavern monsters and needs the paired sweep. Saving the map changes no unbroken game.
- `cavernMonsters(n)`, which the reader says is "ascending", reads the same map; check it still sorts.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § State: the monsters' cavern, lair and return clock.
- `docs/04-implementation/schemas/system-state.md` `ThreatsState`, `save-format.md` § Versions.

## Tests

- A unit test with two cavern monsters spawned into slots in the opposite order of their spawning (a monster killed and its slot taken by a later one), awake and wandering, saved and loaded: the same moves in the same order, and the same 18 stream state, 200 ticks on.
- A monster of cavern 2 standing on the level of cavern 1, with 500 ticks of no target, saved and loaded: it starts home 100 ticks later, to cavern 2's band.

## Decision

Save the map (the file's first way): `ThreatsState.cavernMonsters?: [id, tier, lairTile, noTargetTicks][]`, the living monsters in `monsterInfo`'s own (spawn) order, omitted when none. The species is read back from the creature. Absent (an older save), or for a living `cavern_monster` the list does not name, the load rebuilds as before. The unbroken game is unchanged; only the serialized state (and so the world hash of a game with cavern monsters) gains the field. `cavernMonsters(n)` still sorts. The older-save guardian migration (`wakesNear`) still runs on every cavern monster.

## Progress

Done on t-save-1222: `ThreatsSystem.serialize` and `deserialize` only (src/systems/threats/index.ts), the field in state.ts; test/unit/threats/t1450-cavern-monsters-saved.test.ts (two crawlers spawned against slot order, one of cavern 2 on cavern 1's level with 500 ticks waited: the same map after a load, and the same hash 200 ticks on). Spec: 18 § State, system-state.md, save-format.md § Optional fields.
