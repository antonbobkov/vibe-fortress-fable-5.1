# T-1185 — A lightning flash washes the ground and the goods white and leaves the furniture and trees dark

**Closed:** 2026-12-13, in 808275d3.

**Source:** [play-test 10](../../../reports/audits/2026-12-13-playtest-10.md) § 7 · **Size:** S · **Needs:** nothing; option picked · **Status:** open

## Why

The weather layer's flash (`render/iso/layers/weather.ts`, 23 § Fluids, fire and weather): "on the stroke's frame the whole outdoor ground flashes white" (`ISO_FLASH_ALPHA` 0.45), drawn as a white diamond on each outdoor ground tile in the moving pass (`ctx.push({ kind: 'diamond', … alpha: ISO_FLASH_ALPHA })`). The goods on the ground come out washed with it, but the tables, chairs, beds, statues and tree crowns keep their storm-dark colours (they reach above their tile's diamond, and the renderer draws standing pictures again over the moving pictures behind them).

On the flash frame the reference fortress becomes a pale grey sheet with dark brown table tops, chair backs and tree crowns standing out of it: a negative of the fortress, not a lit one (`out/t-playtest-10-shots/d11-ref-storm-frames/030.png`; the frame before, `/020.png`, for comparison). It lasts one frame, but a storm strikes often, and the dark furniture is what the eye catches.

## What to do

Mock-ups first, then the owner picks:

- **A.** The flash is one wash over the whole outdoor picture, drawn after the moving pass (a single rectangle clipped to the outdoor tiles in view, or every outdoor picture lit by a flash step for that frame), so everything outdoors brightens together.
- **B.** The flash lights pictures rather than covering them: for its frame the outdoor light step goes negative (brighter than day), so the furniture, trees and creatures brighten with the ground, through the same lighting path night uses.
- **C.** Keep the ground wash and lower `ISO_FLASH_ALPHA` so the contrast with the unwashed pictures is small.

Reduced motion keeps no flash, as now.

## Spec

23 § Graphical mode › Fluids, fire and weather (the flash's sentence) and § Lighting (B).

## Tests

Unit (`test/unit/render/iso/`): on a flash frame a table on an outdoor tile is drawn brighter than on the frame before (A, B); with Reduced motion nothing changes. Graphics goldens with storms (`fluids-brook`) re-recorded and named.

## Mock-ups

Drawn by the game itself: `node test/mockups/t1185/run.mjs` (branch `t1185-mockups`, not for master) plays play-test 10's storm clip (`--fixture reference-fortress --scene storm --center 45,60,27`, 4 ticks a frame on the clip's own clock) with one renderer an option and a zoom, each hearing the game's events, and keeps frame 30 (the flash frame of `d11-ref-storm`) and the last frame before it with no flash (frame 28; frame 29 flashes too), at zoom 2 and 1 on a 1280 × 800 map. The options reach the game through Vite transforms of `weather.ts` (the flash diamond's opacity), `renderer.ts` (the outdoors' light step on the flash frame) and `palette.ts` (a step below 0 brightens, clamped); A and D lay their wash or brightening on the drawn picture, which is all outdoors here, so it is the outdoor clip those options name. Pictures in `out/t-gfx-light-shots/t1185/` (`storm-<option>-z<zoom>.png`), and `sheet-1185.png` puts the frame before, Now and A–D side by side at both zooms.

- **Now.** The ground and the goods on it wash to a pale grey sheet; tables, chairs, beds, statues and tree crowns keep their storm-dark colours and stand out of it: a negative.
- **A. One wash over everything** (no ground diamond; a pale cool white, 0.4, over the whole outdoor picture, drawn last). Everything brightens together, so the negative is gone. *Pros:* one fill a flash frame, about the cheapest thing the canvas does. *Cons:* reads as fog or a washed-out photo more than light: colours go grey, contrast drops; the wash must be clipped to the outdoor tiles in view (a hall cut open beside the surface must not flash), which wants a clip path of the outdoor tiles' pictures, not a rectangle.
- **B. The flash lights the pictures** (no ground diamond; the outdoor light step goes to −0.25 for the frame, through the path night and gloom use). The fortress pops into full colour, a little brighter than day, for one frame: lightning lighting the scene. *Pros:* the right look, and it is the renderer's own lighting, so underground is untouched without any clip. *Cons:* the light step is a key of the static layers, so the flash frame needs every outdoor chunk's layers built again under a new key: at zoom 1 that is hundreds of layers in one frame, far past the 8 ms budget (T-1115 measures 13.9–15.1 ms at zoom 1 already), and the paced builder would show the flash late or in patches; keeping the flash's layers built through the storm doubles the layer memory.
- **C. The ground wash, fainter** (`ISO_FLASH_ALPHA` 0.2). *Pros:* a one-number change. *Cons:* the same negative, half as strong; the dark furniture still stands out of a lighter ground.
- **D. B's look at A's cost** (no ground diamond; the drawn outdoor picture added over itself, each channel × 1.8, clamped: the canvas drawing its frame again with `'lighter'` at 0.8). Almost the same picture as B: full colour, everything lit together. *Pros:* one blit of the frame, nothing rebuilt; the static layers and their keys are untouched. *Cons:* brightens what is drawn, so the bolt and the flames brighten too (they are already white-hot); as A, it must be clipped to the outdoor tiles' pictures; the raster backend (goldens, clips) needs the same add.

Reduced motion keeps no flash, as now, in every option.

**Recommendation: D.** It gives B's look (the scene lit, not a negative and not a fog) for the cost of one additive blit, with the static layers left alone, which matters at zoom 1 while T-1115 is over budget. The clip to the outdoor tiles is the one real piece of work: the composer already knows which 8 px cells hold which pictures; a mask of the outdoor tiles' boxes, or simply skipping the add when the view's level is underground, would do.

## Progress

2026-12-13 (t-gfx-light): mock-ups made and the pick written; waiting for the owner. Next: on the pick, drop the ground diamond, add the flash's additive draw after the moving pass in `backend-canvas.ts` and `backend-raster.ts` clipped to the outdoor pictures, the unit test of "What to do" (a table on an outdoor tile brighter on the flash frame; Reduced motion unchanged), and re-record the storm goldens (`fluids-brook`).

2026-12-13 (t-gfx-light-impl): built (option D): the renderer lists the outdoor pictures on the stroke frame (`DrawList.flash`); the raster backend, the canvas composer (a cut copy of its frame added with `lighter`, the frame canvas untouched) and the reference path brighten them ×1.8; the white diamond wash is gone; unit test `t1185-flash.test.ts`, t938's flash expectations moved to `flashNow`. Then: the reference path blends the flash as the composer does (a cut canvas added with `lighter`), pixel for pixel alike; storm flash pictures in out/t-gfx-light-impl-shots/ (storm-z1/z2-f030-before/after). Done.

## Decision

2026-12-13, by the orchestrator (a play-test finding, not owner-raised): **option D**, the drawn outdoor picture added over itself for the flash frame, clipped to the outdoor tiles, in both backends.
