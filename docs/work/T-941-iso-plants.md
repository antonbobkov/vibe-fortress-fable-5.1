# T-941 — Trees, saplings, shrubs and crops on the graphical map

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-935 · **Status:** open

Phase 3. Owns `layers/plants.ts`; parallel with the other layer tasks.

## Why

Woods by species and season, crops by stage ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Plants).

## What to do

- `layers/plants.ts`: trees by `plant:<id>` in the season of the calendar and their two shapes by tile hash, drawn into the level above as 23 › Draw order says; saplings, shrubs with and without fruit; crops by growth stage, the ready sparkle on the 500 ms clock, withered crops; the plant shades of step 2.
- The shared pictures by kind (`plant-kind:<kind>`: broadleaf, conifer, fungus cap, sapling, bush, crop sprout) in `render/sprites/art/plants-base.ts`; the plants' own art is T-954'.

## Files

Owns: `src/render/iso/layers/plants.ts`, `src/render/sprites/art/plants-base.ts`.

## Spec

Written: 23 › Plants.

## Tests

Unit: a crop at each stage, a ready crop sparkles only off Reduced motion, a tree changes with the season, a tree hides the tile behind it and not the one in front. Golden `iso-woods` (the played fixture's forest edge in summer and in winter).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Scope.** The orchestrator narrowed the task to `layers/plants.ts` and its tests. `plants-base.ts` (the `plant-kind:<kind>` pictures) is not written: every one of the 47 rows has its own art (T-954), so the kind pictures only matter for a future row, which shows its glyph until then. It is a follow-up (`T-NEW-plant-kind-pictures.md`).
- **Each state by name.** A tree is `treeAnim(calendar season, shape)`, a sapling `sapling`, a shrub `shrubAnim(season, shrubReady)`, a crop `cropAnim(stage)`; the layer always names an animation. A fungus tree and a cavern patch ask for their season too, and their art draws the seasons alike.
- **Shape by tile.** `treeShape(variant) = (variant >>> 16) & 1` of the scene's surface hash: bits that step 2's variety (grain, tints, the plant shade on bits 7 and 8, flowers from 20) does not read here.
- **Fruit.** A shrub shows fruit while 07's `shrubReady` says it is mature (not regrowing after a gather or a graze); with no 07 reader every shrub does.
- **Winter only outdoors.** A shrub not under the sky is drawn in summer whatever the season (the spec's "an outdoor shrub has a winter look"); a tree always takes the calendar's season.
- **The plant shade.** A `plant:` sprite is drawn in colour (`tint: 'none'`), which a multiply cannot lighten. So a tree or shrub takes step 2's shade as a multiplier, `surface.plantShade(white, variant)`: the darker shade (one tile in four) multiplies the picture by 0.7 (`PLANT_SHADE_DARK`), the lighter shade clamps to white and leaves the picture as drawn. The context's `sprite` ignores a tint on a `none` sprite, so the layer makes that op itself (the frame, the shade dimmed by the tile's light steps). A sapling, as in glyph mode, is not shaded, and neither is a fallback picture (a kind's or a glyph), drawn in its row's colour by the context's rule.
- **No facing.** A plant is drawn at facing 0 at every turn: mirroring it on a turn would move its light to the upper right (T-976's finding).
- **Trees occlude**, as blocks do: the tree's op is marked with `occluding(true)` and drawn again over a moving picture on the tile behind it. Saplings, shrubs and crops do not.
- **Crops in the moving pass.** A crop's stage and readiness change hourly with no event (07 emits none for growth or a heatwave's wilting), so a static picture would go stale. The crop is drawn every frame, among the moving pictures; the static layers and their cache never hold one.
- **The sparkle.** A ready crop (07's `cropReady`) draws three glints, plus signs of `green` lines with a `white` centre, at three of six spots over the crop picked by tile hash, for the one phase in four of the `FLUID_ANIM_MS` clock (`scene.animFrame % 4 === 0`) in which the glyph map flashes it. With Reduced motion it does not sparkle (the work file's test). The glints are not dimmed at night.
- **Withered and stump** are not drawn: no rule shows them yet (T-981).
- **Render-dirty.** The layer's `registerDirtyRule`: `SeasonChanged` marks every chunk; `ShrubRegrown` and `ShrubGrazed` (`tile`) and a `JobCompleted` of `jobType: 'gather'` (`target`) mark the shrub's tile. A sapling that grows into a tree changes the tile, which the base rules already mark.
- **The golden** is `iso/plants-woods` (`test/golden/iso/plants-woods.test.ts`), not an `iso-*.json` of the shared harness: the shared harness has no way to set a season, and the played fixture is on spring day 3 with ten barley at stage 0, about a hundred thousand ticks short of winter. The test loads the fixture, sets its barley to the four stages with every fifth crop ready, sets an oak sapling at (32, 94, 27), and draws the plot and the woods round it through readers whose calendar says summer or winter, at turn 0 (summer, winter) and turn 1 (summer), off Reduced motion so the ready crops sparkle. `npm run golden:update -- iso/plants-woods`.
- **Spec edits not made.** The edit to 23 was outside the files this run was given; the text below is what 23 should say, for the merge:
  - › Draw order, second bullet: "Static pictures (terrain, buildings, trees, saplings and shrubs, items, ground overlays) … the moving ones (crops, creatures, projectiles, effects, animated fluids and fires) …".
  - › Plants, first bullet: drop "its shade varied as step 2 varies it" and add: "A tree or shrub on a tile that step 2 draws in the darker shade is drawn darker by the same factor; the lighter shade leaves the picture as drawn, since a picture drawn in its own colours is shaded by multiplying. A shrub shows fruit while it is mature (not regrowing after a gather or a graze). A plant has no facing: it is drawn the same at every turn. A tree is an occluder (§ Draw order); a sapling, a shrub and a crop are not."
  - › Plants, second bullet: "A crop is drawn at its growth stage, four stages, with the moving pictures, since it grows with no event; a ready crop sparkles, three glints in `green` over it, for the one 500 ms phase in four in which § Animation flashes it, and not at all with Reduced motion; a withered crop is brown."
  - › Performance: the render-dirty list adds "a new season, and a shrub gathered, grazed or regrown".
- **What the screenshots showed.** The played fixture played forward 36,000 to 104,000 ticks (summer, autumn, winter): the trees turn amber in autumn and bare with snow in winter, shrubs keep their fruit, the barley rises to stage 3. It reaches stage 3 by summer day 5 and is still not ready on winter day 6 (dormant out of its seasons and not frost-killed in this biome), so a real ready sparkle is shown only by the golden.
- **Gates run.** lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/render test/golden` (57 files, 297 passed; `test/golden/render/` and the world hashes unchanged; `iso-surface` moved, `iso-halls` did not); CI `ci.yml` run 48089615812 green on this branch (checks, four unit shards, e2e 49 passed). Nothing under `src/core`, `src/systems` or `src/content` changes.
