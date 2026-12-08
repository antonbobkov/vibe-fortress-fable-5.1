# T-946 — Art: the thirty multi-tile workshops

**Closed:** 2026-12-08, in 64359827.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 30 multi-tile buildings (about 600 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The 3 × 3 workshops (alchemist, bowyer, butcher, carpenter, clothier, craftdwarf, farmers_workshop, forge, jeweler, kennel, kiln, kitchen, leatherworks, loom, magma_forge, magma_kiln, magma_smelter, mason, mechanic, runeforge, smelter, smokehouse, still, tannery, trade_depot, wagon, wood_furnace) and the 2 × 2 nitre_bed: nine (four) pieces each, two facings, the props of their trade, and a three-frame working loop for those that move or burn.
- Register every picture with `defineSprite` under its key (`building:<id>` with a `piece` per footprint offset); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/workshops.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-946-art-workshops.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Pieces are animations of one sprite.** The atlas core has no notion of a piece, and the coverage count needs `building:<id>` itself to have art, so each workshop registers one sprite, `building:<id>`, whose animations are its pieces: `'<u>,<v>'` (one frame) for every footprint tile, and `'<u>,<v>/work'` (three frames) for the pieces where something moves or burns. No core change. The buildings layer asks for `pieceAnim(u, v, working)` and falls back to the still piece when the sprite has no `/work` for it (`def.frames`), since the atlas's own fallback for a missing animation is the first piece, not this one. Written into 23 › Graphical mode › Buildings.
- **Facings.** Drawn facing 0 is the footprint as the unturned camera sees it (offset (dx, dy) at view (dx, dy), as `IsoProjection` turn 0 has it); drawn facing 3 is the footprint turned a half turn, so it shows the far sides of the hearths and benches, which turn 2 shows exactly. A mirrored facing (1, 2) shows at view (u, v) the drawn piece (v, u), flipped. A quarter turn is a mirror, as for every building (23: two drawn, two mirrored); most workshop patterns are symmetric, so the swap is rarely seen.
- **How a piece is cut.** Each workshop is laid out once in footprint space as boxes and pixel clusters. A piece draws the boxes clipped to its tile's column and only their real faces (never a cut face), sorted back to front by a topological order of "below, or behind along u or v"; a pixel cluster stands in the tile its point is in. The outline is drawn round each standing part's whole silhouette near the column (the part drawn 0.12 of a tile wider), so the cuts between pieces get none. The test puts the trade depot back together in all four facings and checks the floor runs on across two cuts.
- **Frame.** Every piece is 34 × 72 px with the tile's top centre at (17, 58): the column with a pixel of outline either side, and headroom for a chimney about 2 levels of things tall and its smoke. Nothing reaches the top row (tested).
- **Tint.** `tint: 'material'`. Masonry, floor and frames are drawn in neutral greys (brightest 238); props keep a hue (wood, iron, cloth, copper, water, fire), which the material's colour shades by the plain multiply of T-931. So a basalt forge is nearly black and its fire dull red; a marble one bright. Fire and magma pixels are flagged as lit by themselves (no face shading), but the multiply still darkens them. An untinted layer for fire, glow and runes is a core change: T-979.
- **Floor.** Every workshop but the wagon and the nitre bed stands on a 0.07-thick floor over its whole footprint (flagstones; boards for the carpenter, bowyer, kennel, loom and trade depot), so its footprint reads as one place and the 1 px lip is clean.
- **Layout.** Tall things (hearths, stacks, kilns, looms, racks, shelves) stand on the back tiles of facing 0; the work tile (the centre) holds a low station (anvil, block, bench, quern, banker); the three tiles in front of it hold nothing taller than about a third of a level, so a dwarf at work reads. Seen from the back (facing 3) the tall things stand in front: that is what turning the camera shows.
- **Working loops.** 16 of the 28 have one: the ten with the `fire` tag (forge, smelter, wood furnace, kiln, kitchen, smokehouse, still, magma forge, kiln and smelter: flames rise, mouths flicker, smoke puffs loop seamlessly, magma shimmers), the runeforge (runes pulse, sparks), the alchemist (the cauldron bubbles), the loom (the shuttle crosses), the mechanic (the gears turn), the carpenter (the saw goes) and the farmer's workshop (the quern's handle goes round). The bellows pump. A still workshop's fire is a bed of embers.
- **Cost.** 28 sprites, 926 frames (247 pieces × 2 facings, and 72 moving pieces × 3 frames × 2), on three 1024 px pages (12 MB); about 0.4 s of the atlas build warm in Node (0.55 to 1 s cold). That is a large share of the 1.5 s startup budget (performance-budget.md § Rendering budget) before the other batches land: T-978.
- **Art.** All drawn here, in the classic style of T-921's mock (lit tops, sides at 0.8 and 0.6, a one-pixel dark outline, whole pixels); the mock's workshop code was a starting point (its furnace brickwork, the loom's warp, the anvil) and none of any game's art was looked at or copied.
- **Spec.** 23 › Buildings gains the pieces-as-animations bullet; nothing else changes.
