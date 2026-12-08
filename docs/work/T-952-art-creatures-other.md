# T-952 — Art: crawlers, serpents, the bird, the fish and the Hollow Maw

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 13 species of the other body plans (about 320 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The crawler rig (cave crab, cave crawler, giant cave spider, glow beetle, hollow crawler, wisp), the serpent rig (crocodile, ember newt, giant lizard, magma wyrm), the chicken, the blind fish and the Hollow Maw, with the frames of `ASSETS.md`.
- Register every picture with `defineSprite` under its key (`creature:<id>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/creatures-other.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-creatures-other.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
