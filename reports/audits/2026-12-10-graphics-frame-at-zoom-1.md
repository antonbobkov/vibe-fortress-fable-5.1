# Measurement: the graphical map's frame at zoom 1, the game at 4×

**Task:** T-1115 · **Date:** 2026-12-10 · **Commits measured:** base `3a0af743` (master `d4b74114` with the zoom-1 case added to the measurement), change `159c0ba6` (t1115-zoom1-frame) · **Kind:** the frame of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built and drawn in Chromium on GitHub's runners · **Source:** [the T-1115 work file](../../docs/archive/tasks/T-1115-gfx-frame-at-zoom-1.md), [the fourth graphics play-test](2026-12-10-graphics-playtest-4.md)

## The answer

- **Zoom 1 over the reference fortress with the game at 4× takes 13.9–15.1 ms, past the 8 ms budget**, before and after this change. Zoom 1 is the `Auto` zoom of a 1920 × 1080 window. It is about twice the zoom-3 frame of the same runs (6.8–7.5 ms): the view holds 470 layers and 1,339 moving pictures, not 162 and 622.
- **Where it goes.** The build is 3.8 ms (the moving pass over about 60,000 shown tiles, the creatures' pictures and their silhouettes); the draw is 9–11 ms. Before the change the draw blitted every layer's canvas (3.6 ms) and drew every moving picture (1,366 ops). After it, the composer draws 575 ops a frame, in the cells the moving creatures reach, but the cells cost most of what the layers did: each op under a clip of several hundred cells costs about 15 µs, and the layers above the base's levels are copied box by box (2.7 ms in V8's profile).
- **The change.** (1) The composer now draws the frame at every zoom, zoom 1 too: the base of layers is kept from frame to frame, and a frame is drawn over the last one where it changed. (2) A creature's layers (a dwarf's body, clothes, gear and hair: a run of whole sprites at full opacity anchored at one place) are drawn as one picture from a canvas of them together, kept while the same run is drawn again. The ops drawn a frame at zoom 1 fall from 902 (composer only) to 575; at zoom 3 at 4× from 348 to 210.
- **It helps the frames that are not crowded most.** The played fixture at zoom 1 at 4×: 5.24 ms before, 3.3–4.3 ms after. The reference fortress at zoom 1, in one run that drew both ways on the same runner: 16.7 and 18.9 ms op by op, 15.4 ms composed with runs. Its zoom-3 frame at 4×: 6.2–7.5 ms after (6.9 before on a runner of the same speed).
- **Tried and not kept.** Holding every level in the base when more than 64 pictures are buried (the levels below the view's moving water and animals), so the layers above are not copied each frame: 18.4 ms against 17.5 ms in one run. The frame drawn op by op at zoom 1 (as before): slower than composed in every run that drew both.
- **The pictures match.** The composed frame, runs and all, against a backend that draws every layer and op one by one: 0 pixels differ in 33 frames compared, both fixtures, every run. Every golden is unchanged (the raster backend, which draws the goldens, is untouched).

## How it was measured

`gh workflow run measure.yml -f suite=graphics`; the new case is `at 4× at zoom 1` in `test/perf/graphics-frame-page.ts` (the reference fortress and the played fixture, 1920 × 1080, the world stepped a tick at a time at 80 ticks a second, the median of the last 40 of 60 frames). Base 48691980011 (op by op at zoom 1), its V8 profile 48692000033 (`-f perf_env=GRAPHICS_PROFILE=1`). The composer at zoom 1 alone 48693252079 (profile 48693977087). With runs 48695859028. One run drawing zoom 1 both ways in the same page 48697157898. The base holding every level 48696410504 (same page). The change, two runs started together: 48698525229, 48698546148.

The runners differ by about 1.5× (the still frame took 2.9–5.4 ms across these runs): compare a row with its own still frame.

## Chromium, the reference fortress (1920 × 1080), the game at 4×, median of 40 frames

| Run | Still (zoom 3) | Zoom 3 at 4× | Zoom 1 at 4× = build + draw | Ops drawn at zoom 1 | Played fixture, zoom 1 at 4× |
|---|---|---|---|---|---|
| base 48691980011 | 3.41 | 6.85 | 13.90 = 3.83 + 9.86 (the layers alone 3.57) | 1,366 | 5.24 |
| composer at zoom 1, 48693252079 | 3.61 | 7.42 | 14.82 = 3.76 + 10.87 | 902 | 3.75 |
| with runs, 48695859028 | 2.89 | 6.18 | 13.23 = 3.82 + 9.13 | 575 | 3.33 |
| change 48698525229 | 3.60 | 6.81 | 13.94 = 3.78 + 9.90 | 575 | 4.06 |
| change 48698546148 | 3.73 | 7.53 | 15.07 = 3.85 + 10.69 | 575 | 4.27 |

All times in ms.

## The draw list's build in Node

`GFX_PT4_FRAME=1 npx vitest run -c vitest.perf.config.ts test/perf/gfx_pt4_zoom_frame.test.ts` on a local machine shared with other work (noisy): zoom 1 median 7.9 ms (p90 14.0), zoom 2 5.5, zoom 3 4.2, zoom 4 2.8; 470 layers and 1,361 moving ops at zoom 1. After the change, on the same machine busier: zoom 1 9.4 ms (p90 25.0), zoom 3 5.2; the change does not touch the build (the renderer is unchanged), so the difference is the machine's. In V8's profile of the zoom-1 build: the moving pass's calls into the layers 46 % (the creatures 19 %, the fluids, asked on every shown tile, 8 %, the pass's own loop over the tiles 8 %), the silhouettes 18 % (about 115 sets of pixels worked out a frame, 94 % of them new at 4×, since the creatures slide between tiles), the rest sorting and the redraws.

## What is left

- **The layers above the base's levels, copied cell box by cell box** (2.7 ms of the zoom-1 compose): the base stops below the view's first level with moving pictures when more than 64 pictures are buried, and each level above has hundreds of layers. One canvas per level above the base, holding its layers together, would make that one copy per box per level.
- **The cost of an op under the cells' clip** (about 15 µs at zoom 1 against 4 µs with no clip): when most of the view changes, drawing every moving picture with no clip over a copy of the base may cost less than the cells.
- **The build** (3.4–3.9 ms at zoom 1): the fluids layer asked on every shown tile (its readers give no list of the tiles with mist, smoke or fire), and the silhouettes worked out again every frame for creatures that move.
