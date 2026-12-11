# T-948 — Art: weapons, armour, ammunition, tools and containers as items

**Closed:** 2026-12-08, in 218c54d4.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws about 85 of the 171 item rows. Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- Every row of `items.json` in the weapon, armour, ammunition, tool and container categories (about 85 rows) as an item lying on the floor, with piles for ammunition and the full states of barrels, bags and bins.
- Register every picture with `defineSprite` under its key (`item:<id>`, and `item-cat:<path>` for these categories); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/items-gear.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-items-gear.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Rows.** The batch is every row of `items.json` whose category starts `weapon`, `armor`, `ammo`, `tool`, `container`, `clothing` or `furniture`: 82 rows (18 weapons, 18 armour, 3 ammunition, 7 tools, 6 containers, 4 clothing, 26 furniture). The task's "about 85 of 171" and art-items-goods' "about 86" only add up with clothing and the furniture items on this side: T-949's list (food, drink, seeds, plant products, bars, blocks, logs, cloth, leather, thread, gems, crafts, medicine, powders, fuel, remains) is the other 89 rows and names neither. T-949 must not define `item:` keys of those seven categories or their `item-cat:` paths, or the atlas build fails on the second definition.
- **Category pictures.** 16 `item-cat:` keys, every one a path only these rows carry: `weapon`, `weapon/melee` (the short sword), `weapon/ranged` (the bow), `armor`, `armor/body` (the mail shirt), `armor/head` (the helm), `armor/arms` (the gauntlets), `armor/legs` (the greaves), `armor/feet` (the metal boots), `armor/shield` (the shield), `ammo` (the arrow, with its pile), `tool` (the pick), `container` (the bin, with its full state), `clothing`, `clothing/body` (the tunic), and `furniture`, a slatted crate of its own (ASSETS.md: furniture items as crates). A category picture is its row's drawing under the category's key, frame for frame.
- **One facing.** An item has no facing in the world, so each is drawn once (`facings: 1`), lying as it fell; the items layer draws facing 0 whatever the turn (23 › Items now says so). Long things lie along a 3:1 line rising to the right through the tile's centre, so a sword, a spear or a pick reads at a glance; things that stand (barrels, buckets, boots, helms, furniture) stand.
- **States are animations.** `idle` is one item. The six stackable rows (arrow, bolt, sling stone, candle, firebrand, spike) have `pile`, for a stack of more than one; the six containers (barrel, bag, bin, bucket, pot, basket) have `full`, while they hold something, `idle` being open and empty (an empty bag lies folded flat, a full one stands tied). A state a sprite lacks falls back to `idle` in the atlas. T-940 (the items layer) picks `pile` by the scene's count and `full` by the container's contents; 23 › Items now names the full state.
- **Tints.** All 82 are neutral greys with the brightest pixel white (`tint: 'material'`), the outline excepted. A haft, grip, strap or sole is a darker grey of the same material, so a steel axe's haft is dark steel: the multiply has no second colour (as T-947 found; its follow-up on untinted accents covers this too). The staff and the wand name `rune_cyan`, which colours them through the same greys.
- **Frames.** 34 px wide, `head + 26` px tall, the tile's top centre at (17, head + 13), as the furniture batch's; the head runs from 2 px (the dagger) to 20 px (the statue). 98 sprites (82 rows and 16 categories), 112 drawn frames; one 1024 px page with every other registered sprite.
- **Reused from T-921.** The mock's drawings by row (axe, pick, bow, crossbow, spear, short sword, dagger, warhammer, shield, buckler, helm, mail shirt, breastplate, bucket, bag, candle, quiver, anvil, rope, pot) were the starting shapes; each is redrawn larger in the steep basis with lit sides and an outline, since the mock's were 5 to 9 px and unoutlined.

## Gates (run)

- lint, typecheck, docs:check; `test/unit/render/sprites/` 36 passed, with the batch's `art/t948-art-items-gear.test.ts` (the 82 rows exactly, each own art and in the coverage, the 16 category pictures on paths only these rows carry, every frame at its size and inside it in every facing, pile and full states where expected and unlike idle, every row drawn differently, greys only with white the brightest).
- `npm run sprites:sheet -- item --scale 2`: item coverage 82 own of 171 (the rest are T-949's, glyph until it lands). The sheet and tinted previews (steel, oak, copper, leather, granite) were looked at frame by frame.
- CI `ci.yml` run 48026068499 on `t948-art-items-gear`: checks, unit (4 shards) and e2e green; goldens unchanged (nothing outside the art file, its test, 23's Items sentence and this file changed).
