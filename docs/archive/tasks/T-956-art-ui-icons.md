# T-956 — Art: the interface's icons

**Closed:** 2026-12-08, in 06cbd8f3.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the interface's icons (about 150). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- About 150 icons at 16 × 16: the 27 labors, the 46 skills, the 16 zone types, the designation and build tools, the overlays, the status bar's fields (weather, hall spirit, patients, hostiles, caravan, speed), the log's kinds and the panel tabs.
- Register every picture with `defineSprite` under its key (`icon:<group>/<id>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/icons.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-ui-icons.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (at closing)

- The art is `src/render/sprites/art/ui-icons.ts` (the module map names it; `icons.ts` read as "the interface's icons" beside the item art). 176 keys: the status bar's fields (every weather state, the night moon, population, spirit, patients, hostiles, caravan, speed, paused), the log's six kinds, T-991's six activities and six needs, the 27 labors, `icon:job/<build|craft|deconstruct>` (the job types with no labor), the 46 skills, the 16 zone types, the Designate panel's 14 tools and `build`, `zone`, `cancel`, `select`, the 12 overlays, 19 panels (`icon:panel/<id>`, for their tabs) and `icon:ui/lock`.
- Each icon is 16 × 16, one frame, one facing, in its own colours (`tint: 'none'`). Drawn by a small pen (rectangles, 45° lines, discs, polygons), then the classic light by silhouette (a pixel open above or to the left lit, open below or to the right at 0.8) and the raster's one-pixel dark outline. Whole pixels only; no random stream.
- A labor and its skill, a tool and its labor, show the same picture (mining's pick is the dig tool and the Designate panel's), so one picture means one thing.
- Done with T-991 and T-994: the GUI painter takes the map painter's atlas (`IsoMapPainter.spriteAtlas()`, built on first use, handed over in `app/game.ts`). An icon mark whose key resolves to art hides its cell's glyph and draws its frame fitted to its cells: its covered box (alpha ≥ 128, so a soft shadow is left out), grown by a whole factor or shrunk to the nearest pixel, centred, no plinth. A key with no art keeps T-957's plinth and glyph.
- A picture in greys takes its first cell's colour (the material's or row's colour the panel wrote), except the value colour: the panels write `text_value` when no material is named (a recipe's "any wood"), and a cyan log read as wrong, so there the picture keeps its greys. Written into 24 › Marks.
- Fitted icons are cached per key, colour and size (an LRU of 512 canvases).
- Goldens: `iso/gui-fortress`, `gui-units`, `gui-units-portraits`, `gui-dwarf`, `gui-workshop`, `gui-stockpile` move (icons drawn); `gui-settings` and every map picture golden are unchanged.
