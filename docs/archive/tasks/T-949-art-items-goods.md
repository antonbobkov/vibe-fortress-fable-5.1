# T-949 — Art: food, drink, materials, crafts, medicine and remains as items

**Closed:** 2026-12-08, in 066601a1.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws about 86 of the 171 item rows. Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- Every other row of `items.json` (about 86): food and drink, seeds, plants and their products, bars, blocks, logs, cloth, leather, thread, gems rough and cut, crafts, medical supplies, powders, fuel, remains; piles for the stackable ones (bars, blocks, logs, food, seed).
- Register every picture with `defineSprite` under its key (`item:<id>`, and `item-cat:<path>` for these categories); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/items-goods.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-items-goods.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Rows.** The batch is every item row outside the gear categories (weapon, armor, ammo, tool, container, clothing, furniture): 89 rows, not about 86. T-948's five named categories hold only 53 rows, so its "about 85" counts clothing (4) and furniture (26) as gear too; this batch leaves them to it and defines no key under those categories. The rows: bars and fuel (5), crafts (6), drink, farm goods (6), food (19), medical (18), ore, powders (5), remains (3), seed, stone and gems (6), textiles and animal goods (16), wood (2).
- **Keys.** `item:<id>` for each row; `pile:<id>` for the 28 stackable rows of food, bars, blocks (`stone_block`, `wood_block`), logs and seed, beside T-940's `pile:generic`; `item-cat:<path>` for the 17 categories only these rows have (`bar`, `craft`, `drink`, `farm`, `food`, `food/fish`, `food/meal`, `food/meat`, `medical`, `medical/draught`, `ore`, `powder`, `refuse`, `seed`, `stone`, `textile`, `wood`), each drawn by one of its rows in material greys. Nothing chains to `pile:` yet; see T-984.
- **Solids, ray-cast.** Items are small and round, so each picture is built from solids (box, tapered box, ellipsoid, lathe, tube, flat-ended rod, torus, polygon slab, six-sided crystal, roughened by smooth value noise from `hash01`, carved by one another) in the tile-centred object basis, and drawn by casting the view ray through each pixel's centre (a sphere trace at half the solid's distance, then halving). A pixel takes the nearest solid, lit by its normal with the faces' lights (top 1, +v 0.8, +u 0.6) in steps of a tenth: a flat face is lit exactly as `litBox` lights it (checked pixel for pixel), a round one in bands. A pile's part lying behind another is edged at 0.62 of its shade; then the one-pixel outline. Pixel decals (eyes, flies, glints, a fuse) go over the solids and under the outline. The renderer is local to `items-goods.ts`; the atlas core is untouched.
- **Tints.** 83 rows are neutral greys (`tint: 'material'`), coloured by their material or by their row's own colour (draughts, meals, cheese, …), so the colour-blind palette reaches them too. Each such frame is brightened until its brightest pixel (not an edge) is white, so that pixel shows the colour exactly. Six rows whose own colour is too dark for a multiply to show their shape are drawn in colour (`tint: 'none'`) near that colour: `charcoal_bar`, `coal_bar`, `peat_brick`, `powder`, `powder_keg`, `corpse`. Meals and the feast are one hue under their row colour (the multiply's known limit).
- **Telling rows apart without colour.** The seven draughts have seven bottle shapes (round flask, slim vial with an eye, square bottle with a cross, squat jug with a handle, tall narrow bottle, stubby bottle, pointed flask); the three vials differ too (teardrop phial, a vial on its side with a drop, a hexagonal crystal vial).
- **Facings and frames.** An item lies as it was dropped: one drawing (`facings: 1`), mirrored for the facings to the left, one frame. The exception is the rotten heap, whose flies take two frames (also `item-cat:refuse`, which it draws).
- **Frames.** 34 px wide, `head + 26` px tall, the tile's top centre at (17, head + 13); the head runs from 4 px (flat things) to 18 px (the totem). Rows are scaled from 1 (blocks, logs, the feast, hides) to 1.6 (the ring) to read at zoom 1. A row is drawn at 0.85 of its size in a spread or stacked pile; bars, bricks and blocks lie in courses at full size.
- **Atlas cost.** The batch adds 134 sprites and 165 frames on the shared page; they draw in about 60 ms in Node (warm), about 125 ms for the cold sheet build with every glyph.
- **Spec.** 23 › Graphical mode › Items and The sprite atlas hold as written; no edit. The `pile:` key's chain is the follow-up's.

## Gates (run)

- lint, typecheck, docs:check; `test/unit/render/sprites/` 36 passed, with the batch's `art/t-new-art-items-goods.test.ts` (the 89 rows each own art and counted in the coverage, the category pictures, the piles, every frame at its size, inside its frame, not empty and the same twice, material frames grey and white at their brightest, the six colour rows, the flies' two frames).
- `npm run sprites:sheet -- item --scale 3` (item coverage 89 own of 171; the rest are T-948's rows, glyph) and `-- pile --scale 3` looked at, with zoomed previews of every frame in `gray` and in the rows' own colours.
