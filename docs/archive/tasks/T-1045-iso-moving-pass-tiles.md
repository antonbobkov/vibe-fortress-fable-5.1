# T-1045 — The graphical map's moving pass visits only the tiles that can move

**Closed:** 2026-12-08, in 569ef373.

**Source:** [T-1026's work file](T-1026-iso-items-static-overreach.md) (its timings) · **Size:** M · **Needs:** T-1026 · **Status:** open

## Why

After T-1025, T-1026 and T-989 the reference fortress at 1920 × 1080 and zoom 3 builds its still frame in about 7–8.5 ms against the 3 ms of performance-budget.md § Rendering budget, though only 136 of its tiles have moving pictures. The moving pass still calls every moving layer on every tile the cut shows (2,656 tiles × 8 layers); a profile puts about 4.4 ms in the creatures layer (`SceneLayers.creatures` per tile: `entities.at`, which copies, filters and sorts the tile's bucket, and the rank of each creature) and about 1.7 ms in the buildings layer (`SceneLayers.building` per tile), the rest in fluids, effects, weather and the items' per-tile map lookup.

## What to do

- Let the moving pass find its tiles instead of asking every one: the creatures in view once a frame (by entity, or by the chunks' spatial buckets) and their tiles; the tiles a static build found with moving pictures (an active fluid, a crop, a moving building, a moving item, a burning tile), kept with the built layer like its standing ops; the projectiles and effects playing; weather only where it draws.
- Keep the order: the moving ops are keyed by tile and place as now, so the sorted list and every golden are unchanged.
- Measure the still and moved frames on the reference fortress and the played fixture with T-1005's method, before and after.

## Files

`src/render/iso/renderer.ts` (the moving pass), `src/render/iso/layers/{creatures,buildings,fluids,effects,weather,items}.ts` (what each can tell of its tiles), `src/render/scene/scene.ts`; 23 › Performance and graphical-mode.md § Map layers if the layer contract changes.

## Gates

lint, typecheck, docs:check; the iso unit tests; every iso and render golden byte-identical; world hashes unchanged.

## Decisions (made in the work, with T-968)

- **Each moving layer says where it can draw.** `MOVING_LAYERS` entries carry a `MovingTilesFn` called once a frame (the creatures' tiles and a worn light's glow round them, `creatureTiles`; the effects and stains, `effectTiles`, shared by the layer's two parts; the items the static pass left to the moving pass, `movingItemTiles`; the ground while the weather shows or a strike plays, `weatherTiles`), or `'marked'` for the tiles the static pass marked with `ctx.moving()` (the buildings whose picture moves: their look changes only with a dirty mark of the chunk), or nothing (fluids, overlays, crops: asked on every tile). The creatures, effects and weather start their frame in their `MovingTilesFn`, so a frame that shows none of their tiles still starts one (the pass over every tile kept the last frame's creature boxes when no tile was shown).
- **Same list.** The tiles are visited in the same order and each layer in the same place, so the sorted list is the every-tile pass's; `IsoRendererOptions.everyTile` keeps that pass as the tests' reference (`t968-moving-pass.test.ts`).
- **Measured:** the reference fortress's still frame build in Node 7.3 → 4.0 ms with this alone (GitHub), 2.98 ms with the rest of T-968.
