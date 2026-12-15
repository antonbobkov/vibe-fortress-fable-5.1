# The graphical frame at zoom 1, eighth pass — 2026-12-14

**Task:** T-1115 (eighth pass) · **Branch:** t1115-pass8 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader). The case is `at 4× at zoom 1`: the reference fortress at 1920 × 1080 with the game at 4×, 60 frames, the median of the last 40.

## Result

Still over 8 ms on both final runs. T-1115 stays open. The zoom-1 frame:

| Run (still frame) | Zoom 1 at 4× = build + draw | Moving pass | Composer: cells, buried cells, blit | Pixels differ |
|---|---|---|---|---|
| 49416135755, today's master (5.03 ms) | 9.17 = 4.68 + 4.32 | 3.6 | 3.1: 0.7, 0.9, — | 0 |
| 49425647566, keys and bookkeeping (4.95 ms) | 9.07 = 4.23 + 4.74 | 3.5 | 3.6: 1.0, 0.9, 1.0 | 0 |
| 49426942249, buried pictures kept (4.92 ms) | 8.23 = 3.97 + 4.19 | 3.2 | 3.1: 0.6, 0.7, 0.9 | 0 |
| 49431262288, final, master merged (4.91 ms) | 9.36 = 4.33 + 4.72 | 3.7 | 3.6: 0.8, 0.8, 1.1 | 0 |
| 49431295918, final, master merged (4.42 ms) | 8.50 = 4.04 + 4.24 | 3.4 | 3.3: 0.6, 0.7, 0.9 | 0 |

Every pair in every run drew 0 pixels unlike the reference backend. Master's lighting change (T-1208) put the base at 9.17 ms on a 5.03 ms runner. Pass 7 measured 8.99 ms on a 4.85 ms runner.

## What changed (kept)

Each change was measured both ways round, as half the difference of the two pairs' "b less a" (frame, ms). The game never sets the switch; it is `look-switch.ts`'s `pass8Switch`.

| Change | 49425647566 | 49426942249 | 49431262288 | 49431295918 |
|---|---|---|---|---|
| The keys kept (`keysOff`) | −0.23 | +0.16 | −0.08 | −0.12 |
| The composer's bookkeeping (`composerOff`) | +0.09 | −0.35 | −0.18 | −0.19 |
| The buried pictures kept (`buriedOff`) | — | +0.19 | +0.03 | +0.21 |
| Same both sides (the noise) | +0.01 | +0.32 | +0.24 | +0.18 |

**The keys kept.** The renderer keeps each layer's whole key, overlays included, with the layer's names, and makes it again only when the overlays change. It no longer joins a new string for each of the ~470 lookups a frame. With no weather, the weather layer gives an empty set the renderer can list, so the cut's tiles are not asked one by one. The layer cache stamps a layer it hands out with a count instead of moving it to the end of its map, which cost a delete and a set per layer in view each frame. Past its 1024 layers it lets go of the lowest stamp, the same layer as before (`t1115-layer-cache-used.test.ts`).

**The composer's bookkeeping.** Each row of marked cells keeps its first and last marked columns, so the cells' boxes and the buried cells' boxes walk only those. The moved pictures' hash chains are walked from their first unmatched picture, not past every one matched before.

**The buried pictures kept.** The buried pictures are the moving pictures of the levels below the last one with a layer in view: the river's light under the view. A cell they reach was drawn each time from the low base up: the low base, then each level's layers and buried pictures. They are now kept on a canvas of their own, together with what lies under and over them, drawn cell by cell as frames need them. A cell is drawn again only where the buried pictures, the base or the low base changed since. A frame copies those cells from that canvas, then draws the pictures of the last level up, as it does for its other cells (`t1115-buried-kept.test.ts`: a frame whose pictures above move over still buried ones draws none of them again, and every frame's pixels match the backend drawing every op). In every pair, the buried cells' mean fell from 0.7 to 0.3–0.4 ms. The frame's median did not move (draw −0.01 to −0.03; the frame's +0.03 to +0.21 is in the build, which the change does not touch). Its canvas is one frame's size more.

## Tried and not kept

- **The base copied into the cells box by box** before the clip, not as one part under it (run 49418743254): frame +0.19 ms, draw +0.20.
- **A creature's run kept by a number** worked out from its layers, not a string made of them (run 49425647566): frame +0.06 ms. In Node it saved 0.04 ms of the draw's script.

## What is left

- **The moving pass, 3.0–3.7 ms**, is spread thin. A Node profile over 200 frames: the creatures layer 1.35 ms of 7 (`drawOne` 0.6, the creatures' ranking 0.5), the silhouettes 0.66, `level`'s own work 0.65, `movingTiles`' own 0.5, the redraws 0.31. No part is over 0.7 ms.
- **The composer, 3.3–3.6 ms**: cells 0.6–0.8, buried cells 0.7–0.8, blit 0.9–1.1. The software canvas defers its raster work, so each part's time shows where that work is flushed. About 340 ops a frame are drawn again in about 86 boxes.
- **Building ahead, about 0.5 ms a frame**: the first build of the views a level up and down, paced at 1 ms. In Node the cache grows by about one layer a frame over 200 frames and lets none go, so this is not churn.
- **The runners vary by about 1 ms.** The same code took 8.23 and 9.36 ms on runners with still frames of 4.92 and 4.91 ms.
