# T-NEW — One decision, two drawings: the scene layers under the compositor

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** — · **Status:** open

Phase: foundation. A refactoring of `render/` with no change in what the glyphs show; runs in parallel with the other foundation tasks.

## Why

The compositor decides what each tile shows (which creature is on top, which item, a door's state, a crop's stage, a designation's work state) and flattens it at once into a glyph and two colours. The graphical map must show the same things by the same rules, so the decisions move into `render/scene/` and both the compositor and the iso renderer ask them ([graphical-mode.md](../01-architecture/graphical-mode.md) § `SceneLayers`). A rule of what is shown then has one implementation.

## What to do

- `src/render/scene/types.ts`: `SceneTerrain` (kind, material index, finish: rough, smoothed, engraved, constructed; flags: grass, moss, mud, snow, ash, paved, glass, lit; ramp direction; the per-tile variant hash of 23's surface variety), `SceneFluid` (water or magma, level, active, frozen; mist, smoke, burning), `SceneBuilding` (entity, type id, footprint offset after the orientation, orientation, stage: planned, constructing, built, wreck; state: open, closed, locked, raised, lowered, armed, sprung, lever left or right, on or off; material; magma variant; working), `SceneItem` (type id, material, count on the tile, more than one, corpse, skeleton, rotten, in a container, a packed charge), `SceneCreature` (entity, species id, rank, state colour key of 23 step 6, hostile, unconscious, asleep, ward, flash, glow, carrying), `SceneProjectile`, `SceneOverlay` (designation kind and work state, priority, zone type and selection, usage band, temperature, light, jobs, debug, squad station, tunnel).
- `src/render/scene/scene.ts`: `SceneLayers` with `beginFrame(readers, view)` (the per-frame indexes the compositor builds today: projectiles, glow, tunnels, charges, stations and patrols, usage, claimed jobs and movers) and the per-tile queries of graphical-mode.md.
- Move into it, from `compositor.ts`, `things.ts`, `environment.ts` and `debug-overlays.ts`, every decision of *what* (the creature ranks and ties and the one-a-second cycling, the top item and the corpse rule, the building pattern offset and states, the crop stage and readiness, the designation work state, the night and fog steps). The compositor keeps every decision of *how it looks as a glyph* and calls the scene for the rest.
- Keep the compositor's public surface (`compose`, `composeMapCell`, `terrainCell`, `topCreature`, `rankOf`, `stateColor`, `cursorAt`, `layout`, `onEvents`) as it is; the tests that use it do not change.

## Files

Owns: `src/render/scene/*` (new), `src/render/compositor.ts` (all but the top of `compose`, which T-NEW-graphics-mode-setting adds a hole branch to), `src/render/things.ts`, `src/render/environment.ts`, `src/render/debug-overlays.ts`, `src/render/surface.ts`.

## Spec

The glyph rules of 23 § Compositor do not change. 23 § Graphical mode › Scene says the decisions are shared; edit it only where the split must differ.

## Tests

- Every file under `test/golden/render/` byte-identical (the regression guard), and every existing `test/unit/render/` test green unchanged.
- `test/unit/render/scene/t-new-scene.test.ts`: on the golden scenes, every tile's scene record agrees with the cell the compositor draws (the creature drawn is `creatures(i)[0]`, the item drawn is `items(i)`, the building glyph is the scene building's pattern cell), and the hand-made cases of each moved rule.

## Gates

lint, typecheck, interface:check, docs:check; `npx vitest run test/unit/render test/golden`; CI on the branch (`e2e: N passed`), since the compositor draws every e2e screen. A refactoring: every golden byte-identical, no sweep.
