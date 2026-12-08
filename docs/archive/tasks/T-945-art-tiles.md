# T-945 — Art: every tile, wall, floor and fluid variant

**Closed:** 2026-12-08, in 682560aa.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931, T-935 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 67 tile entries (about 160 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- Every tile entry of `ASSETS.md` § Tiles beyond the base set: ore and gem veins, ice, glass, engraved walls and floors, paved, cave moss, snow, mud, ash, grassy and bare ramps, bone boulders, the cut-top hatching per material class.
- Water, magma, fire, mist and smoke are T-938's (`art/fluids.ts`); this batch draws the web (`fx:web`).
- Register every picture with `defineSprite` under its key (`tile:…`, `fx:web`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/tiles.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-tiles.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (as done)

- **Materials refine a picture by key.** A tile's look by material is a refined key: the base key, then `/<material class>` or `/<material id>` (`tile:wall/rough/ore`, `tile:floor/rough/sand`, `tile:cut/section/metal`, `tile:stair/up/wood`). A picker tries the id, then the class, then the base (`refinedTileKeys`, exported by `art/tiles.ts`), so stone needs no key of its own and sand and clay (soil-class ids) differ from other soil. `TILE_REFINEMENTS` lists what is drawn.
- **What is drawn.** Rough walls of soil, sand, clay, ore (dark rock, bright sinuous veins and flecks), gem (dark rock, faceted crystals), obsidian (conchoidal ridges), ward stone (banded) and ice; smoothed and engraved walls of ore, gem, obsidian, ward and ice (the engraving carved into the class's polished face); built walls of wood (logs, planks on top), metal (riveted plates, tread plate on top) and glass (glass blocks); a metal fortification. Floors: the surfaces `moss` (cushions), `snow` (drifts and sparkle), `mud` (churned ridges and dark puddles) and `ash` (flakes); rough floors of every class above; smoothed and engraved floors of ore, gem, obsidian, ward and ice; built floors of wood (planks), metal (tread plate) and glass (panes). The cut hatched per class (stone diagonal, soil stippled, sand finer, clay dashed, ore hatched and dotted, gem diamonds, obsidian heavy diagonals, ice stars, glass double strokes, ward bands, wood grain, metal cross-hatched), each pattern repeating every 16 × 12 px or a divisor, so the cut has no seam between tiles. Ramps: `tile:ramp/grass` (grassed, bare risers), `tile:ramp/constructed` (worked slabs), refined soil and wood. Stairs of wood and soil. Boulders of ore, gem and bone (a skull on crossed long bones). `fx:web`, untinted pale silk at 0.8 opacity, standing across the tile facing the viewer.
- **Bright marks over darker rock.** A tint multiplies, so nothing can be lighter than the material's colour: a vein, crystal or glint is drawn at white over rock drawn at about 0.7, so it shows in the material's own colour. A very dark material (obsidian `#1C1C24`, coal) therefore reads as near-black whatever the texture; accepted.
- **Translucency is coverage.** Ice and glass walls draw their faces at 0.78 and 0.5 opacity and their shine (lit rims, streaks, glass-block joints) opaque over that, so what lies behind shows through; every other wall is fully opaque (tested). Floors stay opaque: the layer already draws a constructed glass floor at half opacity.
- **Existing pictures unchanged.** Every key T-935 drew draws the same pixels: the textures were refactored into shared helpers (`carve`, the ramp and stair shaders) without changing a value, so the only golden that moves is the one showing a new surface.
- **The layer is not changed here.** The task file owns the art file only, so the terrain layer still asks for the base keys; only the floor surfaces, which it already tried first, show today. Wiring the refinements and drawing the web is T-1012, which also writes the cut-hatching and picture rules into 23 (they are not true until it lands).
- **T-975 and T-1002 closed here** (`art/buildings-base.ts`): see their work files.
- **The test** is `test/unit/render/sprites/art/t945-art-tiles.test.ts`: every key of the batch builds, draws inside its frame, is deterministic and draws each variant differently; tile pictures are greys (outlines dark) and the web its own colour; blocks have `top`/`u`/`v`, ramps `pu`/`pv`/`mu`/`mv`; every natural material class resolves to a refined wall, floor and cut and stone to the base; built wood, metal and glass resolve to theirs; ice and glass walls are see-through and others solid; each cut pattern joins its neighbours' (nine tiles laid as the map lays them).
- **Golden.** `iso-halls` moves: the mud under the stream's shallow water is drawn as `tile:floor/mud` (it was the rough floor in mud's colour). Every other iso and GUI golden, and `test/golden/render/`, unchanged.
- **Expectations changed.** `t939-buildings.test.ts`: "one under construction draws lines" now holds only where no art draws the scaffold (a registry without `building:scaffold`); with the game's art it draws `building:scaffold` in the scaffold colour. "A building with no art draws its glyph fallback" used `building:wall`, which now has art; it uses the same registry without `building:wall`.
