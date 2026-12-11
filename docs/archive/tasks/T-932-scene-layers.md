# T-932 — One decision, two drawings: the scene layers under the compositor

**Closed:** 2026-12-08, in 45fb2e1d.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** — · **Status:** open

Phase: foundation. A refactoring of `render/` with no change in what the glyphs show; runs in parallel with the other foundation tasks.

## Why

The compositor decides what each tile shows (which creature is on top, which item, a door's state, a crop's stage, a designation's work state) and flattens it at once into a glyph and two colours. The graphical map must show the same things by the same rules, so the decisions move into `render/scene/` and both the compositor and the iso renderer ask them ([graphical-mode.md](../../01-architecture/graphical-mode.md) § `SceneLayers`). A rule of what is shown then has one implementation.

## What to do

- `src/render/scene/types.ts`: `SceneTerrain` (kind, material index, finish: rough, smoothed, engraved, constructed; flags: grass, moss, mud, snow, ash, paved, glass, lit; ramp direction; the per-tile variant hash of 23's surface variety), `SceneFluid` (water or magma, level, active, frozen; mist, smoke, burning), `SceneBuilding` (entity, type id, footprint offset after the orientation, orientation, stage: planned, constructing, built, wreck; state: open, closed, locked, raised, lowered, armed, sprung, lever left or right, on or off; material; magma variant; working), `SceneItem` (type id, material, count on the tile, more than one, corpse, skeleton, rotten, in a container, a packed charge), `SceneCreature` (entity, species id, rank, state colour key of 23 step 6, hostile, unconscious, asleep, ward, flash, glow, carrying), `SceneProjectile`, `SceneOverlay` (designation kind and work state, priority, zone type and selection, usage band, temperature, light, jobs, debug, squad station, tunnel).
- `src/render/scene/scene.ts`: `SceneLayers` with `beginFrame(readers, view)` (the per-frame indexes the compositor builds today: projectiles, glow, tunnels, charges, stations and patrols, usage, claimed jobs and movers) and the per-tile queries of graphical-mode.md.
- Move into it, from `compositor.ts`, `things.ts`, `environment.ts` and `debug-overlays.ts`, every decision of *what* (the creature ranks and ties and the one-a-second cycling, the top item and the corpse rule, the building pattern offset and states, the crop stage and readiness, the designation work state, the night and fog steps). The compositor keeps every decision of *how it looks as a glyph* and calls the scene for the rest.
- Keep the compositor's public surface (`compose`, `composeMapCell`, `terrainCell`, `topCreature`, `rankOf`, `stateColor`, `cursorAt`, `layout`, `onEvents`) as it is; the tests that use it do not change.

## Files

Owns: `src/render/scene/*` (new), `src/render/compositor.ts` (all but the top of `compose`, which T-929 adds a hole branch to), `src/render/things.ts`, `src/render/environment.ts`, `src/render/debug-overlays.ts`, `src/render/surface.ts`.

## Spec

The glyph rules of 23 § Compositor do not change. 23 § Graphical mode › Scene says the decisions are shared; edit it only where the split must differ.

## Tests

- Every file under `test/golden/render/` byte-identical (the regression guard), and every existing `test/unit/render/` test green unchanged.
- `test/unit/render/scene/t-new-scene.test.ts`: on the golden scenes, every tile's scene record agrees with the cell the compositor draws (the creature drawn is `creatures(i)[0]`, the item drawn is `items(i)`, the building glyph is the scene building's pattern cell), and the hand-made cases of each moved rule.

## Gates

lint, typecheck, interface:check, docs:check; `npx vitest run test/unit/render test/golden`; CI on the branch (`e2e: N passed`), since the compositor draws every e2e screen. A refactoring: every golden byte-identical, no sweep.

## Decisions (T-932)

- **`render/scene/`** holds `types.ts` (the records, the overlay ids, `CreatureRank`) and `scene.ts` (`SceneLayers`). The compositor, `things.ts`, `environment.ts` and `debug-overlays.ts` keep only the glyph and colour of each record; they re-export the ids and helpers they used to define (`OVERLAY_*`, `DEFAULT_OVERLAYS`, `CreatureRank`, `topItem`, `jobTargetTile`, `CONNECTIVITY_CLASS`), so every caller and test is unchanged. `Compositor.scene` is public: the iso painter can share the compositor's scene or make its own.
- **`creatures(i)` is in rank order**, as 23 § Graphical mode › Scene says ("the creatures in step 6's rank order"), not rotated: the graphical map draws up to three side by side in that order. The one-a-second cycling is `scene.cycle(count)`, the index the glyph map shows this second (0 at frame 0 and with Reduced motion). So the glyph drawn is `creatures(i)[cycle(n)]`; at frame 0 it is `creatures(i)[0]`. `topCreature`, `rankOf` and `stateKey` (the state colour's key) are the scene's; the compositor's methods delegate.
- **Queries beyond the architecture's list**, each the decision the compositor made inline before: `crop(i)` (species, stage, `ready`), `glow(i)` (a worn light's 3×3: 2, 1 or 0), `bloom(i)` (a firebloom's 3×3 this frame), `working(building)` (a worker holds a job at it), `variant(map, i)` (the surface hash), `terrainAt(map, i)` and `terrainInto(map, i, out, variant?)` (the terrain record on a given map; the compositor's public `terrainCell(map, i)` takes one), `buildingIn` and `itemsIn` (on given readers; `ThingLayers.buildingOver(cell, i, readers)` keeps its signature for its tests), `rebind(readers)`, `onEvents` (the attack flash pairs and the bloom moved here) and `overlayOn(id)`.
- **The glyph path allocates no more than before.** The compositor reuses one terrain record (`terrainInto`, asking `variant` only for the tiles it varies), the empty-tile answers are shared frozen values (no creatures, no overlays, the six lighting records), and the frame's readers of 03, 07, 13 and 14 are read once a frame. A local timing of a 160 × 60 compose of the `m2-buildings-items` fortress after 200 ticks (vitest, the machine shared with other agents): 5.6 ms on the branch against 6.6 ms on its base; a first cut that allocated a terrain record per tile and read enum members per tile was 15–50 % slower.
- **`working` is a query, not a field** of `SceneBuilding`: it needs a pass over the claimed jobs, which the glyph map does not draw and must not pay for.
- **Records the 23 § Graphical mode text needs, added now**: `SceneBuilding.role` (`pattern`, `door`, `lever`, `plate`, `bridge`, `trap`, `hearth`, `well`, `floodgate`, `cage`, `plain`, checked in that order, as the glyph rules were), `state` (door and floodgate open or closed, bridge raised or lowered, lever on or off, trap armed, sprung or jammed), `locked`, `danger` (the ruin's unowned armed trap), `occupant` (a cage's creature); `SceneItem.units` (a stack's size), `refuse`, `inContainer`, `charge`; `SceneCreature.state`, `asleep`, `ward`, `flash`, `glow`, `carrying`. Floodgates and cages draw as before in glyph mode (their row glyph).
- **The cycling survives the app's clock.** The app passes `animFrame = Date.now() / FLUID_ANIM_MS`, past 2^31, and the old `animFrame >> 1` wrapped negative: on a tile with several creatures the index went negative and the old compositor drew no creature there for long stretches (CI's first run of this branch crashed on it in `t611` and `t439`). `cycle` halves the clock with `Math.floor` and keeps the index in range. Tests and goldens use small frames, so no golden moves; in the app a stacked tile now always shows one of its creatures.
- **A single-cell caller** (`composeMapCell` on readers the compositor has not composed) now rebuilds every frame index on those readers at frame 0, with the view it had. Before, it rebuilt the fluids, debug sets, projectiles and charges but kept the glow, tunnel and station indexes of the last `compose`. No test depended on the stale sets.
- **Spec**: no edit. 23 § Graphical mode › Scene already says the decisions are shared and the glyph rules do not change. The architecture's `SceneLayers` block in `graphical-mode.md` lists fewer queries than were built and says the creature list is "shown first"; this task does not own that file, so the block is left to the design branch's owner to align with the list above.
- **Gates run**: lint, typecheck, interface:check, docs:check, content:check, strings:check; `npx vitest run test/unit/render test/golden` and the compositor's other callers; every golden byte-identical to master (with T-929's hole branch kept at the top of `compose`); CI run 48021808279 green on the branch rebased onto master 19387e7f (unit 5,693 tests over four shards, e2e 48 passed).
