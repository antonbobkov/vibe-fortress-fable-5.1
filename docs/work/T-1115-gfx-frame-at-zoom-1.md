# T-1115 — Measure the graphical frame at zoom 1 over a big fortress

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** T-1090 · **Status:** open

## Why

T-1090 measures the frame with the game at 4× at zoom 3 only. Zoomed out, far more creatures are in view, and each moves every frame. In the play-test, building the draw list at 1920 × 1080 over the reference fortress (80 dwarves) with the game at 4× (in Node, `test/perf/gfx_pt4_zoom_frame.test.ts`, `GFX_PT4_FRAME=1`):

| Zoom | Median | p90 | Moving pictures |
|---|---|---|---|
| 1 | 7.15 ms | 10.45 ms | 1,355 |
| 2 | 5.33 ms | — | 921 |
| 3 | 4.69 ms | — | 494 |
| 4 | 3.17 ms | — | 301 |

That is the renderer's part only, before the composer draws a pixel. At zoom 1 it is already near the 8 ms budget, and zoom 1 is where a player looks at the whole fortress.

## What to do

- After T-1090, add a zoom-1 case to `test/perf/graphics-frame-page.ts` (the reference fortress, the game at 4×, 1920 × 1080) and report it beside the zoom-3 case.
- If it is over budget, find the cost: the moving pictures listed at zoom 1, the silhouettes, the redraws of standing pictures round each creature. A creature a few pixels tall may not need its redraws, nor its silhouette.

## Tests

The frame measurement's zoom-1 case within 8 ms on two runs on GitHub, or a work file with what is left.
