# T-954 — Art: trees, crops and shrubs

**Closed:** 2026-12-08, in a40729ce.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 47 plant rows (about 265 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The ten trees in four seasons and two shapes, with sapling and stump; the sixteen crops at four stages and withered; the 21 shrubs and wild patches with and without fruit in two seasons.
- Register every picture with `defineSprite` under its key (`plant:<id>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/plants.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-plants.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Drawn in colour.** Every `plant:<id>` sprite is `tint: 'none'`. A plant's colours move with its season and stage (green sprouts, an orange pumpkin; summer green, autumn amber), which one multiplied colour cannot do. Each species' colours are the art's, chosen near its palette colour (`ash_leaf`, `maple_amber`, `pumpkin_orange`, ...); the row's `fg` stays the glyph's.
- **States are animations of one frame.** The plants layer (T-941) picks a state by animation name, with the helpers `treeAnim(season, shape)`, `cropAnim(stage, withered)` and `shrubAnim(season, fruit)` that `art/plants.ts` exports:
  - trees and fungus trees: `spring-a` … `winter-b` (four seasons × two shapes), `sapling`, `stump`;
  - crops and cave crops: `stage0` … `stage3`, `withered`;
  - shrubs and wild patches: `fruit`, `bare`, `winter-fruit`, `winter-bare`.
  A caller that asks for an animation a sprite lacks gets the first by name (the atlas's rule), so the layer must always name one. No animation moves: a ready crop's sparkle and any sway are the layer's.
- **No seasons underground.** A fungus tree draws its four seasons alike, and a cavern patch its winter alike, so the layer can ask every plant the same way. 23 › Plants now says this, and that an outdoor shrub has a winter look (the batch draws shrubs in two seasons).
- **Two shapes** differ in crown proportions and seed (a broadleaf taller and narrower, a pine one tier more, a willow wider, a fern taller, a second smaller tower shroom beside the first).
- **Frames.** Trees 44 × 60 with the tile's top centre at (22, 46), so a crown reaches into the level above; crops and shrubs 36 × 44 at (18, 30). One drawn facing; the turned facings mirror it.
- **Style.** Leaf masses are unions of ellipses (or a conifer's triangular tiers) lit as one body from the upper left in four bands (0.6, 0.8, 1, a 1.12 highlight), with each part's lower-right rim a band darker and leaves broken up in 2 × 2 clusters by `hash01`. Trunks, stalks, stumps, rocks and salt crystals are `litBox`es of the thing basis. Everything that stands is outlined; a crop in rows (barley, rye, cavewheat, flax) is not, since an outline round one-pixel stalks makes a barcode, a crop in a grid takes a 0.55 outline and a wide one (cabbage, pumpkin, hops) the whole one, a sprout half of that. Shadows, fallen autumn leaves, spores and glow are drawn after the outline.
- **Snow** caps every upper edge of an evergreen mass, and dusts 30% of the upper edges of bare twigs and stalks.
- **Wild patches reuse the crops.** `wild_barley` … `wild_wyrmtongue` and the six cavern patches are a five-plant clump of their crop's drawing, mature with fruit, young without; an outdoor clump dries in winter.
- **The mock as reference.** The blob crowns, willow strands, birch marks, mushroom caps, the stalk fern and the pumpkin and barley stages follow T-921's `sprites.ts` and `assets.ts`, ported to the steep thing basis and the four-band light; the rest is new.
- **Stump and withered** are drawn though no rule shows them yet: felling leaves a floor (03), and a dying crop is removed (07). The layer can use the withered picture for a heatwave's wilting crop; see the follow-up.
- **Sheet.** `npm run sprites:sheet -- plant:`: 47 sprites, 375 atlas frames (528 shown with mirrors); plants 47 own, 0 shared, 0 glyph.
- **Gates run.** lint and typecheck clean, docs:check 0 broken links, `test/unit/render/sprites` 34 passed (4 new); CI `ci.yml` run 48022446813 green on this branch (checks, four unit shards, e2e), so the goldens and the world hashes are unchanged. Nothing under `src/core`, `src/systems` or `src/content` changes.
