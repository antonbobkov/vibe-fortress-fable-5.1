# The graphical frame at zoom 1, fifth pass — 2026-12-13

**Task:** T-1115 (fifth pass) · **Branch:** t1115-pass5 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader). The case is `at 4× at zoom 1`: the reference fortress at 1920 × 1080 with the game at 4×, 60 frames, the median of the last 40. The profiled run adds `-f perf_env=GRAPHICS_PROFILE=1`.

## Result

Not within 8 ms yet. The zoom-1 frame on the final unprofiled runs:

| Run (still frame) | Zoom 1 at 4× = build + draw | Composer: cells, buried cells, layers drawn there | Zoom 4 at 4× | Played, zoom 1 at 4× | Pixels differ |
|---|---|---|---|---|---|
| 49119527417 (4.82 ms) | 11.63 = 4.41 + 7.33 | 5.6: 0.9, 2.9, 1.0 ms in 65 draws | 6.30 | 4.06 | 0 in 41 frames |
| 49119537861 (4.26 ms) | 10.26 = 3.93 + 6.24 | 4.8: 0.7, 2.6, 0.9 ms in 65 draws | 4.97 | 3.26 | 0 in 41 frames |
| 49118512522 (4.80 ms), one commit earlier | 9.52 = 3.73 + 5.86 | 4.5: 0.8, 2.4 | — | — | 0 |

Pass 4 measured 10.90 and 11.13 ms on runners whose still frame took 4.69 and 5.21 ms. The gain is about 0.5–1 ms, within what the runners vary by. The first and third runs here have the same still frame (4.8 ms) and differ by 2.1 ms at zoom 1.

## Building ahead, measured both ways

The measurement now also draws the zoom-1 case twice, frame for frame. Two renderers and backends draw one world, stepped once per pair, and which side draws first alternates. One side builds the neighbour levels ahead, as the painter does; the other does not. The figure is the median of the per-frame differences (without less with):

| Run | Reference fortress | Played fortress |
|---|---|---|
| 49118512522 | −0.21 ms (build −0.07) | −0.90 ms (build −0.73) |
| 49119527417 | −0.29 ms (build −0.26) | −1.19 ms (build −0.95) |
| 49119537861 | −0.24 ms (build −0.32) | −0.99 ms (build −0.79) |

The same pairing with both sides alike gave +0.23 ms, so differences under about 0.25 ms are noise. On the reference fortress, building ahead costs at most a quarter of a millisecond in the timed frames. The 8 ms goal is out of reach either way, so the standard case still measures what the player gets from a fresh painter, ahead included.

The paired sides find 969–2,770 pixels differing, at most by 2, on both sides, even when the sides are alike. They are drawn after the zoom-4 case, 60 frames further into the game, so the differences come from the game's state at that point, not from either side's settings. By then, some creatures have half-clear layers over each other. A run drawn as one rounds those pixels differently from the layers drawn one by one, which is the known difference the spec names. This is very likely what T-1160's profiled runs hit: the profiler slows the paced frames, and the world reaches such a state inside the timed cases. The paired cases' pixels are reported per side and kept out of the measurement's pixel check. Every standard case found 0.

## What changed (kept)

- **No fill under a covering blit.** The composer filled the whole view with the background before blitting the frame over it. The frame is opaque (drawn over the base, which is filled with the background first), so the fill is skipped when the blit covers the view. Paired in the same runs: draw −0.47 and −0.43 ms (frame −0.67 and −0.18).
- **Rows with no marked cell are skipped** when the cells are turned into boxes (`cellBoxes`). The same boxes come out, with no scan of empty rows.
- **A run's key is made once per moving list.** The backend asks for a creature run's key when it gets the runs ready and again when it draws them; the key is now kept per list.
- **The creatures layer asks the renderer for its frames.** The renderer keeps `atlas.frame`'s answer by sprite, animation, frame and facing, as `ctx.sprite` already did. The creatures layer asked the atlas directly for every layer of every creature, every frame; in Node that was 23% of the creatures layer's own time.
- **A creature's blit makes its op in one object literal**, not three spreads, with its fields in the same order.
- **A silhouette's pixels loop only over the columns** where both its mask and its body lie (`made`). In Node, about 85 of the 100 silhouettes asked for each frame were new and were worked out this way.

In Node, the build of the reference fortress's zoom-1 frame at 4× fell from 6.10–6.17 ms to 5.62 ms in two of three alternating pairs. The third pair was level.

## Tried and not kept

- **Ops cut to each cell box** instead of one clip of all the boxes (each picture drawn within each box it reaches, the base copied box by box). Paired: draw +0.48 and +0.60 ms (frame +0.33 and +0.41). The pixels were the same.
- **Cells grown to the box round each group of touching cells** (when the box is at most twice the group plus 16 cells), so there are fewer, larger boxes. Paired: frame +0.87 and +1.12 ms. Grown and cut to the boxes: +1.06 and +1.44 ms.
- **Opaque canvases** (`alpha: false` for the base and frame canvases). Paired: frame −0.16, −0.38, −0.86, +0.14 and −0.30 ms over five runs, about the noise of the pairing (+0.23 ms). Not kept.

## What the profile showed

The profiled run (49118515060, still frame 4.94 ms) took 11.72 ms at zoom 1: build 4.68 (moving pass 3.6) + draw 7.14 (compose 5.5: cells 0.8 with 376 ops in 134 boxes; buried cells 2.9 with 212 ops in 37 boxes; layers drawn there 1.0 ms in 65 draws).

- **The buried cells' time does not follow their ops.** In frames where the buried pictures barely changed (2–15 ops in 1–4 boxes, about one frame in three), the buried pass still read 2.0–2.5 ms. With none (frame 41), it read 0.1 ms, but that frame's compose was only 0.7 ms less than in those frames. The canvas defers its work, so a part's time partly shows where the deferred work is flushed. Frames with many buried ops (200–430) take about 2 ms more in compose than frames with few. That is the real cost of the river's water on the two levels below the view, which changes in about two frames of three.
- **The silhouettes are worked out anew for most creatures each frame.** Their cache key includes the mask's place relative to the creature, which changes whenever either moves.
- In Node, the creatures layer is still the largest part of the moving pass: frame lookup (now kept), the sprite resolve, the dwarf's picture, spatial lookups and the scene's per-frame creature records.
