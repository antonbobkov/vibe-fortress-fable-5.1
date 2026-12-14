# The graphical frame at zoom 1, third pass — 2026-12-13

**Task:** T-1115 (third pass) · **Branch:** t1115-zoom1 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader). The case is `at 4× at zoom 1`: the reference fortress at 1920 × 1080 with the game at 4×, 60 frames, the median of the last 40. The profiled runs add `-f perf_env=GRAPHICS_PROFILE=1`.

## Result

Not within 8 ms yet. The zoom-1 frame on the two final unprofiled runs:

| Run (still frame, static layers alone) | Zoom 3 at 4× | Zoom 1 at 4× = build + draw | Parts (moving pass; composer: cells, buried cells, layers drawn there) | Played, zoom 1 at 4× | Pixels differ |
|---|---|---|---|---|---|
| 49057974415 (6.04 ms, 0.97) | 7.91 | 12.23 = 4.58 + 7.60 | 3.6; 5.6: 1.0, 2.8, 1.0 ms in 65 draws | 4.07 | 0 in 41 frames |
| 49058666387 (5.62 ms, 0.86) | 8.23 | 13.49 = 5.27 + 8.03 | 4.2; 6.2: 1.1, 3.1, 1.1 ms in 65 draws | 4.42 | 0 in 41 frames |

On the first diagnostic run of the pass, before the changes (49048837470, still frame 6.00 ms), it was 14.82 = 5.60 + 9.26. Of that, the moving pass took 4.6 ms and the composer 6.5 ms: cells 1.1, buried cells 3.5, and the layers drawn under them 2.5 ms in 103 draws. The second pass measured 11.53 and 14.23 ms, on runners whose still frame took 3.21 and 3.92 ms. The still case now takes 5.5–6.0 ms on every runner of this pass, so the runners cannot be compared with the second pass's by that case.

The second run's atlas build case failed its budget in Node (1,501 ms against 1,500). Nothing in the atlas changed, and the same case failed in pass 2.

## What the profile showed

- **The buried cells.** At zoom 1, the river's water on the two levels below the view's top (seen through open air) is a buried moving picture. It changes in about two frames of three, and its cells were drawn again from the background up through every level's layers: 54 layers, many of them a chunk wide, over water that covers a few hundred 8 px cells. A probe of the buried area showed that the layers' ops reach about a third of the cells their bounds reach (z25: 1,384 of 2,408; z27: 740 of 1,952). The layers of the lowest levels with buried pictures account for half of what is left.
- **The fluids layer in the moving pass** was asked on every tile the cut shows (about 60,000 at zoom 1). Only 25–175 of them had water moving, mist, smoke or fire.
- **What is left, by the last profile** (49057976639, the slow runner, ms a frame): the canvas draws 4.6, the moving pass 2.3 (the creatures 1.2), silhouettes 1.3 (their pixels worked out again for shapes new each frame, 0.8), the frame read back to time it 1.0, the build's other work (the level's redraws, the layer cache) about 1.0.

## What changed

- **The cells a buried picture reaches are drawn again over a low base**: a second kept canvas holding the background and the layers of the levels up to the lowest with buried pictures, brought up to date as the base is. Above it, only the later levels are drawn.
- **A layer is drawn there only where its ops reach.** Each layer has a map of the 8 px blocks its ops' boxes reach, worked out once for its list of ops. Elsewhere its canvas is clear, so leaving it out changes no pixel. A layer that reaches many of the cells is drawn once, within the cells' bounding box, rather than whole.
- **The fluids layer's moving pass is asked only on the tiles whose fluid may move.** The new reader lists `fluids.activeTiles()`, `fluids.mistyTiles()` and `materials.smokyTiles()`, with `materials.burningTiles()`, give the tiles. A reader without the lists falls back to every tile.
- **A creature's frames' key** for silhouettes and its body is joined once per list of frames, not for every mask.
- The measurement's probe reports the composer's cells, the buried cells, the layers drawn there whole and in part, and the levels built and drawn ahead.

Pixels: 0 differ on every unprofiled run, and the picture goldens are unchanged. The fluids golden's readers now list the tiles they call flowing and burning, as the real readers do.

Tried and not kept: holding the zoom-1 case still until the levels next to the view were built ahead. With the game at 4× the layers keep changing, so about 0.7 ms a frame is still built ahead. It also made the profiled runs differ by one in some pixels, as did every profiled run of the pass (T-NEW, [the profiled frame's pixels](../../docs/archive/tasks/T-1160-profiled-frame-pixels-off-by-one.md)).

## Next suspects

- **The moving pass, 3.6–4.2 ms**: the creatures layer (about 1.2 ms in the profile; T-1150's area while it works there) and the silhouettes' pixels for creatures that moved (0.8 ms, almost every shape new at 4×).
- **The buried cells, 2.8–3.1 ms**: the copy of the low base and the moving ops of three levels under one clip of a few hundred cells. Drawing the river's level with no clip over a level canvas would trade the clip for a full-frame copy.
- **The composer's other work, about 1.8 ms**: the frame blitted to the screen and the cells' bookkeeping (`cellBoxes`, `changedBoxes`, `reaches`).
