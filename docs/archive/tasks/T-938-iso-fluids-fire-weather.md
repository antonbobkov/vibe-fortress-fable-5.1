# T-938 — Water, magma, ice, mist, smoke, fire and weather on the graphical map

**Closed:** 2026-12-08, in 034e5832.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-935 · **Status:** open

Phase 3, map content. Owns `layers/fluids.ts` and `layers/weather.ts`; parallel with the other layer tasks and the art batches.

## Why

Rivers, waterfalls, the Sea of Fire and burning halls must read at a glance in graphics mode ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Fluids, fire and weather).

## What to do

- `layers/fluids.ts`: water and magma surfaces at their level's height, the ramps by level band, translucency over the floor at levels 1 and 2, the four flow frames of an active tile (from the scene's `active`), magma's glow, ice as its material, mist and smoke veils, flames on burning tiles.
- `layers/weather.ts`: rain and snow particles over the outdoor columns in view by 23 § Animation's hash, the storm flash, the night and fog steps handed to the layer cache.
- The art for these (water and magma surfaces by band and frame, veils, flames, drops, flakes) in `render/sprites/art/fluids.ts`.

## Files

Owns: `src/render/iso/layers/fluids.ts`, `src/render/iso/layers/weather.ts`, `src/render/sprites/art/fluids.ts`.

## Spec

Written: 23 › Fluids, fire and weather.

## Tests

Unit: a tile at each level draws its band; an active tile animates and a settled one does not; Reduced motion stills both and drops the particles. Golden `iso-river` (the reference fortress's river and channel) and `iso-magma` (a stepped world with the Sea of Fire in view).

## Gates

lint, typecheck, docs:check; the unit test and the two goldens; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Scope.** The orchestrator gave the run `layers/fluids.ts`, `layers/weather.ts` and `art/fluids.ts` and their tests, and closed T-986 with it: the weather is drawn from T-955's sprites (`WEATHER_FX`), and `art/fluids.ts` draws no drops or flakes. The spec is written at the merge from the text below (the run edits no file outside its own).
- **Keys.** `fluid:water` (sides `u1` … `u7`, `v1` … `v7`) and `fluid:water-top` (`top`), in greys, tinted by the band's water ramp colour (`water_1`, `water_2`, `water_3`, `water_7`), so the ramp keeps its one definition in the palette; `fluid:water-light` (`still`: two glints, three variants by tile; `flow`: four frames of pale streaks); `fluid:magma` (sides) and `fluid:magma-top` (`top0` … `top3` by band), `fluid:magma-light` (`flow`), `fx:fire` (`burn`, three frames), `fx:veil/mist` and `fx:veil/smoke` (`drift`, four frames). Magma, fire, mist and smoke are drawn in their own colours (`tint: 'none'`), as T-979 asks of light: the magma bands mirror the palette's magma ramp in the art. The surface is its own sprite in the diamond's frame, lifted by the layer; the sides are drawn from the floor to the surface.
- **Height.** A surface stands `fluidHeightPx(level) = round(level × ISO_LEVEL_PX / FLUID_MAX_LEVEL)` px over its floor (1, 3, 4, 6, 7, 9, 10), whole px so the top and the sides meet. Level 7 water is level with the floor of the level above, so a river at the level below the grass is flush with its banks.
- **Bands and translucency.** The band is 04's (1–2, 3–4, 5–6, 7: `fluidBand`, the same as the glyph map's `levelBand`). Water's opacity by band is `WATER_ALPHA` = 0.55, 0.8, 0.85, 0.9: the floor shows through the shallows, hardly through the deep. Magma is opaque.
- **Sides.** A liquid's +u and +v sides are drawn where the tile in front on the same level is in view, discovered, not a wall or fortification, and holds less of a liquid; a side is drawn the full height of the tile's own level (the tile in front draws after it and covers its foot).
- **A seamless surface.** The surface textures are periodic over a square four tiles on a side in the view: a tile shows the piece `(u mod 4) + 4 (v mod 4)` (`surfaceVariant`, 16 frames). A body of water or a sea of magma reads as one surface, with no seam and no short repeat (a per-tile pattern made the Sea of Fire a wallpaper, and a pale rim drew the tile grid on a river). Glints are per tile (three variants by world place).
- **Static and moving.** The still surface and its sides are static: a level change comes with `FluidsChanged`, which dirties the chunk. 04's `isActive` turns off with no event when a tile settles, so the flow is never cached: the moving pass draws `*-light`'s `flow` over an active tile's static surface on the presentation clock (a frame every `ISO_FRAME_MS`; the streaks move an eighth of a tile along +u a frame and loop in four). Mist, smoke and fire change with no event and are moving too.
- **Light.** Magma and flames take no lighting step (they light themselves at night); water, its glints and the veils are dimmed with the tile.
- **Ice** is not this layer's: frozen water is a wall or floor of `ice`, which the terrain layer draws. A frozen tile draws nothing here.
- **Fire.** `fx:fire` over a burning tile (embers and three tongues), and on a burning tree a second fire at its crown, 22 px up, a frame out of step. A burning block (a constructed wooden wall) is not drawn alight: the moving pass does not visit blocks (follow-up).
- **Veils.** Mist, smoke and the weather's fog, heat and frost are drawn by one function (`veil`, exported by `layers/fluids.ts`): the sprite's first animation, at `VEIL_ALPHA` = 0.7, a frame every `VEIL_SLOW` = 4 sprite frames, each tile starting from a frame its hash picks. A veil's frame is taller and wider than its tile, so neighbours overlap; all on one frame, a fog over a field lined up into diagonal stripes. With Reduced motion each veil keeps its tile's frame, still (the work file's "first frame" read as "no motion").
- **Where the weather lands.** On the ground: a tile the cut shows that is not a block, is outdoors (`isOutdoor`) and is not empty air (a floor, a ramp, stairs, a plant's or a boulder's ground, or a liquid's surface, lifted by its height). Each column takes the weather once, where it lands, whatever the view's level.
- **Rain and snow.** One ground tile in `PARTICLE_ONE_IN` at a time carries a particle. A tile's particle lives a cycle (`RAIN_CYCLE` 8 sprite frames, `SNOW_CYCLE` 16), each tile's cycle starting at an offset its hash picks; whether it has one in a cycle is the hash of the tile and the cycle, and it lands at a point of the inner half of the diamond its hash picks. A drop falls `RAIN_FALL_PX` = 36 px over `RAIN_FALLING` = 5 frames (`fall`, slanting with the art) and splashes for 3 (`splash`); a flake drifts down `SNOW_FALL_PX` = 40 px turning through its four `fall` frames. The hash is the layer's (`weatherHash`), over the tile, its level and the slot: a golden stays reproducible.
- **Storm.** The clock is cut in slots of `STORM_SLOT` = 4 sprite frames; a slot whose hash is 0 modulo `STORM_ONE_IN` = 12 strikes (about one every 6 s): the stroke (`fx:weather/storm`, `strike` through the slot) lands on the ground tiles whose hash is 0 modulo `STRIKE_ONE_IN` = 256, unlit, and on the slot's frame `FLASH_FRAME` = 1 every ground tile takes a white diamond at `FLASH_ALPHA` = 0.45. A storm also has rain (`WEATHER_FX`).
- **Reduced motion.** The clock is 0: the flow and the flames show their first frame, the veils one still frame each, and no drop, flake, stroke or flash is drawn.
- **Constants.** The layer's numbers (`WATER_ALPHA`, `VEIL_SLOW`, `VEIL_ALPHA`, the rain, snow and storm numbers) live in the layer files for now, as T-942's `ISO_STEP_TWEEN_MS` did; moving them to `src/render/constants.ts` and 23's table is a follow-up.
- **The golden** is `iso/fluids-brook` (`test/golden/iso/fluids-brook.test.ts`), not the work file's `iso-river` and `iso-magma`: the played fixture's only surface water is a stream two levels down, undiscovered, and neither fixture has magma in view. On the reference fortress, by its river (deep, level 7, one level below the grass), the test pours a brook stepping down from 6 to 1 off the river's west bank, a magma pool at levels 7, 6, 5, 3 and 1, and sets a tree and two tiles of grass alight; it draws through readers whose weather is the view's and whose liquids all flow. Views: rain at turn 0 (1375 ms) and turn 1 (1500 ms), the same with Reduced motion, and a storm on its first flashing frame at zoom 1. `npm run golden:update -- iso/fluids-brook`.
- **Shared goldens moved:** `iso-halls` (the played fixture's stream runs through the hall the halls setup digs, on its floors, and is now drawn) and `iso/buildings` (the reference fortress's river is now drawn in its bed). `iso-surface`, `iso/creatures-raid`, `iso/plants-woods` and every file under `test/golden/render/` are unchanged.

### Spec text (made at merge by the orchestrator)

23 › Fluids, fire and weather, in place of its three bullets:

- Water fills a tile to its level: its surface stands `level / FLUID_MAX_LEVEL` of the level's height over the floor, rounded to a whole pixel, in the colour of its band of the water ramp (1–2, 3–4, 5–6, 7), translucent so the floor shows through at levels 1 and 2 and hardly at 7, with its +u and +v sides drawn where the tile in front on its level is not a block and holds less of it. The surface's texture runs on from tile to tile, so a lake reads as one surface. An active tile's surface flows, pale streaks moving along it in four frames; a settled one is still, glinting. Magma is the same with the magma ramp, opaque, a glowing melt with dark crust drifting on it, and is not darkened at night. Ice is a block or floor of `ice`, drawn as terrain.
- Mist and smoke are pale and dark drifting veils over their tiles. A burning tile has flames, three frames, over whatever burns, a burning tree in its crown too; flames are not darkened at night. Each tile's veil starts at a frame of its own, so a field of veils does not move in step.
- Rain and snow fall on the outdoor ground in view (an outdoor tile that is not empty air, a liquid's surface included), each tile carrying a falling drop and its splash, or a drifting flake, for one cycle in `PARTICLE_ONE_IN`, chosen by the hash of § Animation. Fog, a heatwave and a cold snap lay a veil over every outdoor ground tile. A storm strikes now and then: a stroke of lightning onto a ground tile and the outdoors flashing white for one frame. With Reduced motion no drop, flake, stroke or flash is drawn and every veil is still.

23 › Draw order, second bullet: "the moving ones (crops, creatures, projectiles, effects, flowing fluids, mist, smoke, fires and weather)". 23 › Performance: nothing changes (a liquid's level comes with `FluidsChanged`, already listed). `01-architecture/graphical-mode.md` § Map layers: "the static pass builds a chunk's cached layer (terrain, fluids' still surfaces, …)".
- **Not fixed here:** the storm's flash is a `diamond` op; T-937 found the canvas backend dropping diamonds on the left half of the map in the browser and fixes it on its branch, so a browser flash may miss that half until T-937 merges. A burning tree's crown flame can be covered by the tree itself when a moving picture stands behind the tree: the renderer redraws a level's occluders over all its moving pictures (T-998's).
- **What the screenshots showed** (the harness's raster backend, `scratchpad/gfx/t938/`): the reference fortress's river deep navy with glints, flush with its banks; its magma pocket at z 10 (revealed) a molten melt with drifting crust and glowing sides; the Sea of Fire at z 3 one surface with a four-tile repeat; a tree and grass set alight burning in three-frame flames (the fire did not spread in 200 ticks); the played fortress played forward into rain (2,000 ticks), a storm (8,000) and fog (14,000): drops and splashes on the ground, thin out-of-step fog banks.
- **Gates run.** lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/render test/golden` (63 files, 342 passed; `test/golden/render/` and the world hashes unchanged); CI `ci.yml` run 48104932087 green (checks, four unit shards, e2e 50 passed). Nothing under `src/core`, `src/systems` or `src/content` changes.
