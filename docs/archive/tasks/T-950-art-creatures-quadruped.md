# T-950 — Art: the quadruped rig and its 29 species

**Closed:** 2026-12-08, in cd10b1ba.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 29 quadrupeds and their young (about 1,000 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- One quadruped rig (body, legs, head, tail; idle 2, walk 4, attack 3, hurt 1, lying 1, asleep 1 per facing, two facings) re-skinned across the 29 quadrupeds of `creatures.json` (badger … yak, with T-921's bear, boar and wolf as their own shapes), and the young of the breeding animals with idle and walk.
- Species colours from their rows; size from their `size` class.
- Register every picture with `defineSprite` under its key (`creature:<id>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/creatures-quadruped.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t950-art-creatures-quadruped.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **27 species, not 29.** `creatures.json` has 27 rows with plan `quadruped` (badger … yak); `ASSETS.md`'s 29 was a round count. Every one has art of its own: coverage of creatures goes from 0 to 27 own.
- **One rig in profile, two drawings.** The mock's creatures are side views in pixel templates; the rig keeps that look and builds each frame from parts (torso, four legs, neck, head and muzzle, ears, horns, tail, coat marks) laid back to front, each lit by the classic rule: its top rows at 1, its side at the flank's light, its underside a step darker, and a one-pixel outline round all. Facing 0 (toward the lower right) is the front drawing: the +v flank at 0.8, the chest and the face's front at 0.6, the eye shown. Facing 3 (toward the upper right) is the back drawing: the torso foreshortened to 0.8, the +u flank at 0.6, the rump at 0.8, the head a pixel farther up, drawn behind the torso with no eye, and the tail nearest. Facings 1 and 2 are the atlas's mirrors (T-931).
- **A row of proportions per species** (`QUADRUPED_BUILDS`): torso, legs, neck reach, head, muzzle, and the kinds of ears, horns, tail, coat and attack, with flags for a hump, a swan neck, a mane, a dorsal stripe, a beard, a dark face or legs, hooves, claws, the badger's mask, the rockgnaw's teeth and blindness, and the rabbit's hops. The bear, the boar and the wolf keep the mock's silhouettes (the bear's shoulder hump and low head, the boar's bristled crest and tusks, the wolf's long legs and low brush) through their rows.
- **Size from the row's `size`.** Every length scales by the cube root of `size / 40` (a size-40 sheep or deer is the unit), so a mass eight times as great draws twice as long. The frame is the size class's: tiny (size ≤ 10) 24 × 20, small (≤ 30) 34 × 26, medium (≤ 70) 38 × 34, large (≤ 150) 48 × 40, huge 60 × 48, the tile's top centre on the feet's row with room below for the shadow and a lying animal's legs. Each build carries the `size` it was drawn for; the test fails if a row's size moves it to another class.
- **Animations.** Idle 2 (the head dips a pixel, the tail flicks), walk 4 (a diagonal gait with a foot lifted mid-swing and a one-pixel bob; the rabbit hops), attack 3 (wind-up, strike, recover; the strike by kind: a bite opens the jaw and lunges, a butt drops the head forward, a claw raises the near foreleg, a kick throws the hind legs back), hurt 1 (recoil, mouth open, eye shut), asleep 1 (belly down, legs tucked, head on the ground, eye shut, back still lit) and lying 1 (on its side for the unconscious and the dead: no lit back, legs stuck out stiff, head flat). Frame counts are `ASSETS.md`'s.
- **Species tint, details in greys.** Every pixel is a grey (or the core's outline colour) and the atlas multiplies it by the species' palette colour, so the colourblind alternates carry through. A detail cannot be paler than the species' colour (T-931's plain multiply): antlers, tusks, the fox's tail tip and the badger's stripe show by shape and by standing at full light beside a flank at 0.8; eyes, noses, hooves and dark manes are low greys. A dark species (yak `#2E2A28`) draws nearly black.
- **A soft shadow** (black at 0.28, an ellipse two rows deep under the feet) is part of each frame, drawn after the outline on empty pixels only.
- **The young: `creature-young:<id>`.** No key for a juvenile existed. A young animal of the ten quadrupeds that breed (camel, cat, cow, dog, goat, horse, pig, reindeer, sheep, yak: the rows with a `breeding` block) is drawn by its own key with idle 2 and walk 4: 0.6 of the adult's linear size (its size class from `size × 0.216`), the head 1.3 and the legs 1.15 times the adult's proportion, no horns, a smaller hump. The key has no chain and no content row, so the atlas resolves it with no colour of its own: the creatures layer colours it by the species' `fg` and falls back to `creature:<id>` when no young picture exists. Written into 23 › Creatures and › The sprite atlas.
- **The sheet.** `npm run sprites:sheet -- creature: --scale 2` and `-- creature-young: --scale 3`; the young show in `gray` there (no row colour), adults in their species' colours.

