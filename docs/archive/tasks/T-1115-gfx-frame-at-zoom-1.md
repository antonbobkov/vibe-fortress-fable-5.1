# T-1115 — Measure the graphical frame at zoom 1 over a big fortress

**Closed:** 2026-12-14, in f5efdc73.

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** T-1090 · **Status:** open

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

## Decision (orchestrator, 2026-12-14)

The graphics frame budgets are judged on a runner-normalised figure, not raw ms, because GitHub's runners differ in speed by about 25 % and a frame is about twice the still frame of its own run. Normalised frame = frame ms × (4.0 / the same run's still-frame ms), what the frame would take on a runner whose still frame is 4.0 ms. The budget stays 8 ms on that figure, on two runs. (Recorded in performance-budget.md § Rendering budget and 23 § Graphical mode › Performance.)

## Progress (2026-12-10, branch t1115-zoom1-frame)

Still open: zoom 1 on the reference fortress with the game at 4× takes 13.9 and 15.1 ms on two runs on GitHub (the zoom-3 frame of the same runs 6.8 and 7.5 ms), past 8 ms ([the measurement](../../../reports/audits/2026-12-10-graphics-frame-at-zoom-1.md)). Done:

- **The measurement's zoom-1 case**: `at 4× at zoom 1` in `test/perf/graphics-frame-page.ts`, after the zoom-3 cases, both fixtures; with `GRAPHICS_PROFILE` its V8 profile too.
- **The composer draws the frame at every zoom**, zoom 1 too (it drew only above 1): the base of layers kept, a frame drawn over the last where it changed. The played fixture at zoom 1 at 4×: 5.24 → 3.3–4.3 ms.
- **A creature's layers are drawn as one**: a run of whole sprites at full opacity anchored at one place, from a canvas of them together, kept while the same run is drawn again (1,024 kept, at most 24 made a frame, the rest drawn layer by layer). Ops drawn a frame at zoom 1: 902 → 575; at zoom 3 at 4×: 348 → 210. Pixel for pixel the frames of a backend that draws every op (0 pixels differ in every run).

| Run (still frame) | Zoom 3 at 4× | Zoom 1 at 4× = build + draw | Played, zoom 1 at 4× |
|---|---|---|---|
| base (3.41 ms) | 6.85 | 13.90 = 3.83 + 9.86 | 5.24 |
| change (3.60) | 6.81 | 13.94 = 3.78 + 9.90 | 4.06 |
| change (3.73) | 7.53 | 15.07 = 3.85 + 10.69 | 4.27 |

In one run drawing zoom 1 both ways on the same runner: 16.7 and 18.9 ms op by op, 15.4 ms composed with runs.

Decisions:

- **No creature loses its redraws or its silhouette at zoom 1.** Zoom 1 draws the art at its own size (a dwarf about 29 px tall), not a few pixels: the redraws keep a wall or a table in front of a creature, the silhouette shows it behind one. Leaving them out would change the picture at the `Auto` zoom of a 1920 × 1080 window.
- **The base stops below the first level with moving pictures when more than 64 are buried, as before.** Holding every level in it at zoom 1 (283 buried pictures: water and animals on the levels below the view) was slower in the same run (18.4 against 17.5 ms).
- **A run's pixels** are those of its layers drawn one by one but where a pixel neither clear nor opaque lies over another's (canvas blending is rounded per draw); the measurement compares against a backend that draws every op and finds none differ. The raster backend, the goldens' and the screenshots', draws op by op as before.

Left to do (the zoom-1 frame's profile on GitHub, `measure.yml -f suite=graphics -f perf_env=GRAPHICS_PROFILE=1`):

- The layers above the base's levels copied box by box over the changed cells: 2.7 ms. A canvas per level above the base holding its layers would make it one copy per box per level.
- An op under the cells' clip costs about 15 µs at zoom 1 (4 µs with none): with most of the view changing, drawing every moving picture with no clip over the base's copy may cost less.
- The build, 3.4–3.9 ms at zoom 1: the fluids layer asked on every shown tile (about 60,000), and about 115 silhouettes' pixels worked out again a frame for creatures that move (94 % new at 4×).

## Progress (2026-12-12, branch t1115-zoom1-pass2)

Still open: zoom 1 at 4× on the reference fortress takes 11.53 and 14.23 ms on two runs (still frames 3.21 and 3.92 ms; the first pass 13.9–15.1 ms on runners at 3.41–3.73 ms), 0 pixels differ ([the measurement](../../../reports/audits/2026-12-12-graphics-frame-at-zoom-1-pass-2.md)). Done:

- **Every level in the base however many pictures are buried**: buried pictures marked by 8 px cell, the base stopping below them only when their cells cover more than a quarter of the frame (the rule of 64 is gone; holding every level was the faster way on the same runner, 8.35–8.78 against 9.16–10.57 ms).
- **Silhouettes and runs on shared page canvases** (`canvas-pages.ts`), made before the frame draws from them: no canvas made a silhouette or a run, and no wait for a page between draws.
- **The opacity set only for an op not opaque.** (The map rect is still filled before the blit, whatever it covers: the painter's rule that it is painted before its cells.)

Left to do (by the profile of the pass):

- The layers drawn again under the buried pictures' cells, about 2.7 ms at zoom 1: a second base holding the levels up to the first with moving pictures would halve them.
- The moving pass, 3.3–4.3 ms: the fluids layer asked on every shown tile (it needs a set of the tiles with moving water, mist, smoke or fire from `systems/fluids` and `systems/materials`), and the silhouettes' pixels of shapes new each frame (1.2 ms).
- New tinted frames, eight a frame at 50–100 µs each (a canvas each): onto shared pages as the runs.
- The frame blitted to the screen, 1.1–1.9 ms at 1920 × 1080: unavoidable while the frame is a canvas of its own.


## Progress (2026-12-13, branch t1115-zoom1)

Still open: zoom 1 at 4× on the reference fortress takes 12.23 and 13.49 ms on two runs (still frames 6.04 and 5.62 ms; 14.82 ms before the pass on a runner at 6.00 ms), 0 pixels differ ([the measurement](../../../reports/audits/2026-12-13-graphics-frame-at-zoom-1-pass-3.md)). Done:

- **A low base for the buried pictures' cells**: the background and the layers of the levels up to the lowest with buried pictures, kept as the base is; those cells copy it and draw only the levels above.
- **A layer drawn under those cells only where its ops reach** (a map of its 8 px blocks, worked out once for its ops): the layers drawn there 2.5 ms in 103 draws → 1.0–1.1 ms in 65.
- **The fluids layer's moving pass on the tiles whose fluid may move**, from the new reader lists `fluids.activeTiles`, `fluids.mistyTiles` and `materials.smokyTiles`, with `materials.burningTiles` (25–175 tiles, not every shown tile).

Left to do (by the pass's profile):

- The moving pass, 3.6–4.2 ms: the creatures layer, and the silhouettes' pixels for shapes new each frame (0.8 ms).
- The buried cells, 2.8–3.1 ms: the low base's copy and three levels' moving ops under a clip of a few hundred cells.
- The composer's bookkeeping and the blit, about 1.8 ms.
- The profiled measurement finds pixels off by one at zoom 1 (T-NEW, [the profiled frame's pixels](T-1160-profiled-frame-pixels-off-by-one.md)).

## Progress (2026-12-13, branch t1115-pass4)

Still open: zoom 1 at 4× on the reference fortress takes 10.90 and 11.13 ms on two runs (49078068927, 49078092253; still frames 4.69 and 5.21 ms; 0 pixels differ). Before the pass, master took 15.68 ms on a slower runner (49075322029, still frame 7.95). The runners vary too much to credit the pass with that gap: in-run, the kept code took 12.2–13.5 ms on runners at 5.5–6.6 ms, about pass 3's numbers. Parts of the final runs: build 4.6 (moving pass 3.6–3.7, ahead built 0.5–0.6) + draw 6.3–6.6 (compose 4.7–4.9: cells 0.8–1.1, buried cells 2.4, layers in part 0.8–0.9 in 65 draws).

Done:

- **Silhouettes ruled out by their boxes before their pixels**: a creature whose candidate silhouettes' boxes (its solid pixels' box, the mask's solid pixels' box and the mask's clip) together cover less than `ISO_SILHOUETTE_MIN_HIDDEN` of its solid pixels is not silhouetted, and no pixels are worked out (it would have been ruled out by `hiddenShare` anyway; same pictures). In Node, `silhouettePixels` time per frame fell about a third. The silhouettes' whole part fell only about 0.15 ms: most candidates pass the bound, and the loop over the levels above (`overAbove`) stays.

Tried and not kept:

- **Cells drawn again with no clip onto a scratch canvas** (the bounds of the cells), then copied into the cells under one clip. A/B in the same runs: 17.96 / 18.32 / 18.32 ms against 13.50 / 13.42 / 12.18 ms under the clip, and 3,183 pixels differed (at most by 2). Copying the cells' bounds in and out costs more than the clip saves, so drawing ops under the cells' clip stays.

Found:

- **Building ahead is a start-up cost the case catches.** The views a level up and down are other layers (a layer's key holds the view level), so at zoom 1 about 600–940 layers are built ahead from a fresh renderer. Counted in Node, building ahead ran in 204 of the first 519 frames of a still view, then stopped. At 4× it ran in 126 of 1,500 frames, spread out. The case times frames 21–60 of a fresh renderer, when nearly every frame builds ahead (0.5–1.0 ms a frame). That share is not in the steady frame.

Left to do:

- The moving pass, 3.6–3.7 ms: the creatures layer (in Node about a third of the moving pass; `scene.creatures` makes each creature's record anew per frame, and its blits), the silhouettes' pixels for creatures that moved, and `level`'s own work (sorting and filtering the keyed ops of 9 levels).
- The buried cells, 2.4 ms, and the cells 0.8–1.1 ms: ops under a clip of a few hundred cells. A scratch canvas did not pay (above).
- The frame's blit and fill, about 1–1.9 ms at 1920 × 1080.
- The profiled measurement's pixels off by one (T-1160) are still open. The first profiled run of this pass, on master, again found 916 pixels.

## Progress (2026-12-13, branch t1115-pass5)

Still open. Zoom 1 at 4× on the reference fortress took 11.63 and 10.26 ms on the two final runs (49119527417, 49119537861; still frames 4.82 and 4.26 ms; 0 pixels differ), and 9.52 ms one commit earlier (49118512522, still frame 4.80). Parts: build 3.9–4.4 + draw 6.2–7.3 (compose 4.8–5.6: cells 0.7–0.9, buried cells 2.6–2.9, layers in part 0.9–1.0 in 65 draws). See the [report](../../../reports/audits/2026-12-13-graphics-frame-at-zoom-1-pass-5.md).

Done:

- The view is not filled under the frame's blit when the blit covers it (paired, draw −0.4 to −0.5 ms).
- Rows with no marked cell are skipped in `cellBoxes`; a run's key is made once per moving list.
- The creatures layer takes its frames from the renderer's kept `frameOf`, builds each blit's op in one literal, and a silhouette's pixels loop only over the columns its mask and body share. In Node, the build fell about 0.5 ms.
- The measurement draws the zoom-1 case paired, with and without building ahead, frame for frame (the median of the per-frame differences). Building ahead costs 0.21–0.29 ms in the timed frames on the reference fortress and 0.9–1.2 ms on the played one. The standard case keeps it in.

Tried and not kept: ops cut to each cell box without a clip (+0.3–0.4 ms); cells grown to the boxes round their groups (+0.9–1.1 ms, +1.1–1.4 ms with cutting); opaque canvases (within noise).

Left to do, largest first:

- **The buried water, about 2 ms of compose in two frames of three.** The river's lights on the two levels below the view (z25 and z26, 150–160 moving ops) are buried, so each change draws their cells again from the low base through the upper levels' layers. Ideas: draw the water's animation less often at zoom 1 (a spec decision: its frame changes every `FLUID_ANIM_MS`, but the moving ops change in two frames of three, so first find what changes in the frames between, for example the light's flicker or the clock's sub-steps); or keep the upper levels' layers over the low base in a canvas of their own (not pixel-identical in general: blending in a different order rounds otherwise).
- **The moving pass, 3.0–3.6 ms.** In Node the creatures layer is still the largest share: the sprite resolve, `dwarfPicture`, spatial lookups, and `scene.creatures` making each creature's record anew per frame. Silhouettes are worked out anew for about 85 of 100 per frame, because their key holds the mask's place relative to the creature. Keying by the shape (frames, mask frame and the offset between them) would reuse them while a creature stands still behind a moving one, but not while it moves.
- **Part times in the browser mislead.** The canvas defers its work, so the time shows where it is flushed. Profile with a one-pixel read after each part (in the probe, not the game) before acting on a part's time.
- T-1160: the paired cases show the run-against-layers rounding 60 frames further into the game, which is very likely what the profiled runs hit.

## Progress (2026-12-14, branch t-frame-ratio): closed on the normalised frame

Closed. The measurement now prints every case raw and normalised, and ends each fixture with the budget's cases against 8 ms normalised (`graphics-frame.spec.ts`, `normalisedMs` and `budgetRows` in `graphics-frame.ts`). On two runs with no renderer change, zoom 1 at 4× on the reference fortress:

| Run | Still frame | Zoom 1 at 4× = build + draw | Normalised | Pixels differ |
|---|---|---|---|---|
| 49463525565 | 4.36 ms | 8.39 = 3.80 + 4.35 ms | 7.68 ms | 0 |
| 49463530653 | 4.36 ms | 8.52 = 4.33 + 3.99 ms | 7.82 ms | 0 |

Both within 8 ms normalised. The earlier passes' final runs read the same way: pass 8's 9.36 and 8.50 ms are 7.62 and 7.69 normalised, pass 9's 8.02 and 10.39 ms 7.84 and 7.96. The margin is thin (0.2–0.3 ms normalised); the next change that adds to the zoom-1 frame should be measured against it. See the [report](../../../reports/audits/2026-12-14-graphics-frame-normalised.md).

## Progress (2026-12-14, branch t1115-pass9)

Still open; no code change kept. On three runs with master merged, the zoom-1 frame took 8.02 ms (49455160855, still frame 4.09 ms), 10.39 ms (49455173863, still 5.22) and, before the merge, 7.71 ms (49453956186, still 4.42); 0 pixels differ in every case. The frame stays about twice the still frame, so whether it is under 8 ms depends on the runner. See the [report](../../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-9.md).

Tried and not kept:

- **Building ahead only in the time a frame has to spare** (ISO_FRAME_BUDGET_MS less the frame's own build and the last frame's draw, as `IsoFrame.drawMs`). Measured both ways round, it was 0.22 ms worse (49453956186): the building ahead it puts off falls into the measured frames.
- **The zoom-1 case timed apart**, with no static-only frame and no compare between its timed frames (as the pairs are since T-1201): 7.26 against 7.71, 7.73 against 8.02 and 11.03 against 10.39 ms. That is no steady bias, so the case is measured as before.
- **Fewer draw calls or a smaller blit.** A creature's layers are already one cached run, and the composer already skips unchanged pictures. The map and the UI share the screen canvas, so the frame must be blitted whole. In a local software-canvas bench a 1920 × 1080 blit takes about 0.9 ms whatever its mode.

Left to do:

- The build's script, about 4 ms on GitHub, is spread thin. In Node, the creatures layer takes 1.5 ms (`drawOne` 0.9, the creatures' ranking 0.3), the silhouettes 0.8, `level` 0.5, `movingTiles` 0.45 and the redraws 0.2. The buried levels' liquid overlays call `drawOverlays` about 640 times a frame and draw nothing.
- The draw: native canvas work about 2.6 ms (drawImage 3.1, the read 1.4 in a profiled run), and its script about 1.6 ms (silhouettes 0.7, the composer's hashes and ink boxes 0.5, changed boxes 0.3).
- Runner speed: 7.7–8.0 ms on runners whose still frame is 4.1–4.4 ms, 10.4 on one at 5.2.

## Progress (2026-12-14, branch t1115-pass8)

Still open. Measured after master's new lighting (T-1208): the base took 9.17 ms (49416135755, still frame 5.03 ms). This pass took 9.36 ms (49431262288, still 4.91) and 8.50 ms (49431295918, still 4.42) on the final runs, 8.23 ms (49426942249, still 4.92) before master's merge; 0 pixels differ in every pair. See the [report](../../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-8.md).

Done, each measured both ways round (`pass8Switch` in `look-switch.ts`):

- **The keys kept, and the cache's lookups.** A layer's whole key (with its overlays') is kept with its names and made only when the overlays change, not joined anew for each lookup. With no weather, the weather layer gives a set of no tiles the renderer can list, so it is not asked of every tile. The layer cache stamps a layer it hands out with a count, not moving it to its map's end (a delete and a set for each layer in view, each frame); past 1024 layers it lets go of the lowest stamp, the same layer as before. Frame −0.23, +0.16, −0.08, −0.12 ms over four runs.
- **The composer's bookkeeping.** The cells' rows are walked within their marked columns, and the moved pictures' hash chains from their first unmatched picture. Frame +0.09, −0.35, −0.18, −0.19 ms.
- **The buried pictures kept.** The pictures below the last level with a layer in view, with what is under and over them, are kept on a canvas of their own, cell by cell as frames need them. They are drawn again only where they, the base or the low base changed. A cell they reach is copied from that canvas, not drawn from the low base up. The buried cells' mean fell from 0.7 to 0.3–0.4 ms in each pair, but the frame's median did not move (draw −0.02, −0.03, −0.01).

Tried and not kept:

- **The base copied into the cells box by box** before the clip, not as one part under it: frame +0.19 ms.
- **A creature's run kept by a number** worked out from its layers, not a string: +0.06 ms.

Left to do, largest first:

- **The moving pass, 3.0–3.7 ms** (build 4.0–4.3). It is spread thin: in Node, the creatures layer is 1.35 of 7 ms (`drawOne` 0.6, the creatures' ranking 0.5), the silhouettes 0.66, `level`'s own work 0.65 and `movingTiles`' 0.5. No part is over 0.7 ms.
- **The composer, 3.3–3.6 ms**: the cells 0.6–0.8 ms, the buried cells 0.7–0.8, and the blit 0.9–1.1. The browser's raster work shows up in whichever part flushes it.
- **Building ahead, about 0.5 ms a frame.** This is the first build of the levels above and below over the measured frames, not churn: in Node the cache grows by about one layer a frame, and none are let go.
- The runners vary by about 1 ms. The case is 8.2–8.5 ms on runners whose still frame is 4.4–4.9 ms, and 9.4 ms on one at 4.9 ms.

## Progress (2026-12-14, branch t1115-pass7)

Still open. Zoom 1 at 4× on the reference fortress took 7.67 ms on one run (49329706858, still frame 4.21 ms) and 8.99 ms on the other (49329879167, still frame 4.85 ms, a slower runner); 0 pixels differ. Pass 6 took 9.66–11.60 ms on runners at 4.40–5.74 ms. See the [report](../../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-7.md).

Done:

- **The cells marked by the pictures' ink.** The composer marked the cells a moving picture reaches by its frame's whole box, and a creature's frame has room round it for every pose: most of it is clear. It now takes the box of the pixels the picture can draw (`draw-list.ts`'s `inkBoundsInto`: the packed cuts of its frame's layers within its clip; for a silhouette, the creature's cuts within its mask's). The cells drawn again a frame fell from 489 ops in 140 boxes (pass 6's profile) to about 340 in 85. Measured both ways round: frame −2.64, −0.74 and −0.98 ms (draw −2.74, −0.92, −1.13) on the reference fortress; −0.07, −0.13, −0.15 on the played fixture.

Tried and not kept:

- **The cells grown to hold their pictures whole, drawn with no clip.** Each marked cell grown till every picture (a backend run as one) drawn again over it lies within the cells, so the pass needs no clip (capped at twice the marked cells: moving water would grow them along the whole river). Both ways round: +0.44 ms alone, and with the ink boxes −0.71 against the ink boxes' −2.64 alone (the same run). Grown, the cells drew more pictures again (452 ops in 102 boxes against 336 in 86) than lifting the clip saves.

Left to do, largest first (by the runs above):

- **The moving pass, 2.5–3.5 ms** (build 3.4–4.6 ms in all): `movingTiles` (the creatures layer most), the silhouettes, sorting. Spread thin; no part over 0.6 ms in pass 6's profile.
- **The composer, 2.9–3.2 ms**: the cells 0.7, the buried cells 0.8–0.9 (the river's light below the view, once in 7–8 frames), the frame's blit and read about 1.4. What is left in the cells is about 340 ops a frame: a creature's run, its shadow (semi-transparent, so never part of the run), its silhouettes and the standing pictures drawn again over it, each its own image.
- **Layers built at 4× and building ahead**, 0.5–1.0 ms a frame.
- The runners vary: on the faster runner the case is within budget; on one at 4.85 ms it is 1 ms over.

## Progress (2026-12-14, branch t1115-pass6)

Still open. Zoom 1 at 4× on the reference fortress took 11.41 and 11.60 ms on the two final runs (49272172073, 49272176785; still frames 5.74 and 4.96 ms, slow runners; 0 pixels differ), and 10.77 and 9.66 ms on the first two runs of the kept change (49268868986, 49268875389; still frames 4.90 and 4.40). Master before the pass took 13.16 ms on a runner at 5.95 ms (49249750430). See the [report](../../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-6.md).

Done:

- **The flowing light read as its frame changes** (spec 23 § Fluids, fire and weather; a spec change, recorded there). The river's light on the two levels below the view changed in two frames of three at 4×: not its four frames (every `ISO_FRAME_MS`, 7.5 frames), but which tiles 04 had active and their levels, a pixel up or down, at every fluid step. The fluids layer now keeps, per renderer, the active liquid tiles and their levels as the light's frame last changed, and draws the light from them; mist, smoke and fire are read every frame as before. In Node the buried moving ops now change once in 7–8 frames, not in two of three. Measured both ways round in six runs: frame −0.53, −0.93, −2.23, −1.51, −1.32 and −0.94 ms on the reference fortress (draw −0.85 to −2.06), nothing on the played fixture.
- **T-1201**: pairs compared after their timed frames, a same-sides pair in every run, and changes measured both ways round (`bothWays`).

Tried and not kept:

- **The pictures within the cells drawn with no clip** (only those reaching past the marked cells under it, the clip set again as needed): +5.21 and +3.71 ms (draw), with 53 clips set a frame against 2. Setting the cells' clip (140 boxes) costs roughly 0.1 ms each time in Chromium's software canvas, far more than drawing under it saves.

Left to do, largest first (by the profiled run 49272182396, 14.2 ms on a runner at 7.0 ms):

- **The cells drawn again round the moving creatures**, about 4.3 ms of `drawImage` in `cellsAgain`: 489 ops in 140 boxes under one clip. Clips are dear (above), cutting ops to the boxes and growing the boxes were tried in pass 5; what is left is fewer ops reaching the cells (a creature's redraws and silhouettes drawn as part of its run, so one image a creature).
- **The moving pass, 2.8–4.3 ms**: `movingTiles` 2.4 (the creatures layer 1.1), the silhouettes 0.9, `level`'s own sorting and the redraws' lookups. No single part is over 0.6 ms in the browser's profile.
- **Layers built at 4×** (items hauled), 0.5–1.0 ms a frame within the paced budget, and building ahead 0.5–0.8 ms in the case's frames (start-up, pass 4).
- **The frame's blit and read**, about 1.4 ms at 1920 × 1080.
- The runners vary by 1.5× (still frames 4.4–7.3 ms in this pass's runs): on a runner at 4.4 ms the case took 9.66 ms. Even then the target is about 1.7 ms away.
