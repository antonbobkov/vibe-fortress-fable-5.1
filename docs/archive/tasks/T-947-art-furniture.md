# T-947 — Art: furniture, mechanisms and traps

**Closed:** 2026-12-08, in 634853df.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 33 single-tile buildings and their states (about 100 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The 33 single-tile buildings: beds, tables, chairs, chests, cabinets, coffins, racks, doors, hatches, bridges, floodgates, levers, pressure plates, traps (cage, spike, weapon), chain posts, cages, the hearth, lamps, candle stands, lanterns, hives, drying racks, nest boxes, archery targets, rune circles, wells; with their states (open and shut, raised and lowered, armed and sprung, left and right, lit and dark) and two facings.
- The shared scaffold and the planned and wreck looks are the layer's; this batch draws the built pictures.
- Register every picture with `defineSprite` under its key (`building:<id>`, and the `building-tag:<tag>` shared pictures); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/furniture.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-furniture.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Rows.** The batch is every one-tile building that is not a construction: 35 rows, not 33. ASSETS.md counted before `armor_stand`, `blast_trap`, `memorial_slab`, `statue` and `stone_fall_trap` were all on the list; with them, the batch is `archery_target`, `armor_stand`, `bed`, `beehive`, `blast_trap`, `cabinet`, `cage_building`, `cage_trap`, `candle_stand`, `chain_post`, `chair`, `chest`, `coffin`, `door`, `drawbridge`, `drying_rack`, `floodgate_building`, `hatch`, `hearth`, `lantern`, `lever`, `memorial_slab`, `nest_box`, `pallet`, `pressure_plate`, `rune_circle`, `spike_trap`, `statue`, `stone_bed`, `stone_fall_trap`, `straw_pallet`, `table`, `weapon_rack`, `weapon_trap`, `well`. The 2 × 2 `nitre_bed` is the workshops batch's. The eight constructions (`wall`, `floor`, `paved_floor`, `ramp`, the three stairs, `fortification`) are tiles once built and have no `building:` picture here; see T-975.
- **States are animations.** A building's state names the animation it is drawn in, by the scene's `SceneBuildingState` names; `idle` is the state it is built in (a door, hatch or floodgate shut, a bridge lowered, a lever off, a plate up, a trap armed, a light lit). The others: `open` (door, hatch, floodgate), `locked` (door, the red bar), `raised` (drawbridge), `on` (lever to the right, plate pressed), `sprung` (every trap), `off` (hearth, candle stand, lantern out). A state a sprite lacks falls back to `idle` in the atlas, so `closed`, `lowered`, `armed` and `jammed` need no frames (a jammed trap shows armed). The scene gives no state to a hatch, a plate or a light today; their frames wait for it.
- **Animations.** The hearth's fire has 3 frames, the candle stand's and the lantern's flicker 2, the beehive's bees 2, the rune circle's glow 2. The hearth's wide glow and its pulse on the 1000 ms clock are the buildings layer's (23 › Buildings), not drawn in the sprite.
- **A cage holding a creature** is drawn in three passes: `back` (the floor and the far bars), the creature, then `front` (the near bars and the roof). `idle` is the whole empty cage.
- **Facings.** Each picture is drawn once in the thing's own frame, its front toward +u; the back drawing (facing 3) is the same thing turned a quarter, front toward −v. Symmetric things (table, hatch, plate, traps, chain post, cage, hearth, lights, rune circle, well) have one facing. A door, floodgate and drawbridge lie across their facing: facings 0 and 2 stand along v, 1 and 3 along u, so the layer picks the facing whose parity matches the wall (or the bridge's orientation).
- **Tints.** 29 rows are neutral greys coloured by their material (`tint: 'material'`), the brightest pixel white. Six rows whose look is their light or paint are drawn in colour (`tint: 'none'`): the hearth, the candle stand, the lantern, the rune circle, the archery target and the beehive; a plain multiply would colour their flames and runes by the stone. Two coloured accents are kept in tinted sprites because a multiply only darkens them: the locked door's red bar and the well's water.
- **Shared tag pictures.** The 26 function tags only these rows carry each get `building-tag:<tag>`, drawn by the first row that carries it (`sleep` the bed, `store` the chest, `light` the candle stand, `trap:spike` the spike trap, …). `fire`, `rack`, `container` and `blocks_fluid` are left out because workshops carry them too, and a key defined twice fails the build.
- **Frames.** 34 px wide (the diamond and its outline), `head + 26` px tall with the tile's top centre at (17, h − 13); the head runs from 3 px (the pressure plate) to 28 px (the statue). 61 sprites, 260 drawn frames, one 1024 px page.
- **Spec.** 23 › Graphical mode › Buildings already lists these states; no edit.

## Gates (run)

- lint, typecheck, docs:check; `test/unit/render/sprites/` 35 passed, with the batch's `art/t947-art-furniture.test.ts` (every row own art, tag pictures, every frame at its size and inside its frame, every state and back drawing distinct, the state names and fallbacks).
- `npm run sprites:sheet -- building --scale 2`: building coverage 35 own of 71 (the rest are workshops and constructions, glyph). The sheet and tinted previews (oak, granite, gold) were looked at frame by frame.
- CI `ci.yml` run 48019803174 on `t947-art-furniture`: checks, unit (4 shards) and e2e green; goldens unchanged (nothing outside the art file and its test changed).
