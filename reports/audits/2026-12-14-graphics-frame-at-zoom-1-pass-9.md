# The graphical frame at zoom 1, ninth pass — 2026-12-14

**Task:** T-1115 (ninth pass) · **Branch:** t1115-pass9 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader). The case is `at 4× at zoom 1`: the reference fortress at 1920 × 1080 with the game at 4×, 60 frames, the median of the last 40.

## Result

Not under 8 ms on both runs, so T-1115 stays open. The pass kept no code change. The frame stays about twice the still frame, so whether it is within 8 ms depends on the runner:

| Run | Still frame | Zoom 1 at 4× = build + draw | Timed apart | Pixels differ |
|---|---|---|---|---|
| 49453956186, building ahead in spare time (before master's merge) | 4.42 | 7.71 = 3.35 + 4.16 | 7.26 | 0 |
| 49455160855, final, master merged | 4.09 | 8.02 = 3.60 + 4.36 | 7.73 | 0 |
| 49455173863, final, master merged | 5.22 | 10.39 = 4.87 + 5.10 | 11.03 | 0 |

Pass 8 measured 9.36 ms (still frame 4.91 ms) and 8.50 ms (4.42 ms) on the same code as these runs' zoom-1 case.

## Tried and not kept

- **Building ahead only in the time a frame has to spare.** The renderer counted its own build and the backend's last draw (`IsoFrame.drawMs`, timed on the game's clock) against an 8 ms budget. It built ahead only in what was left, at most `ISO_AHEAD_BUILD_MS` and nothing under 0.25 ms. Measured both ways round in 49453956186 it was **+0.22 ms** (pairs: −0.32 and +0.13 "b less a"; the same both sides −0.05). The levels next to the view still have to be built. Putting that work off moves it into the measured frames.
- **The case timed apart.** As the pairs have been since T-1201, there was no static-only frame and no compare between the timed frames. It was 0.45 and 0.29 ms faster on two runs and 0.64 ms slower on the third. That is no steady bias from the measurement, so the case is measured as before.
- **Fewer draw calls, or a smaller blit.** A creature's layers already draw as one cached run, and the composer already skips pictures that did not change. The map and the UI draw onto one screen canvas, so the frame cannot blit only its changed boxes: the screen does not keep the last map frame. In a local Chromium software-canvas bench, a 1920 × 1080 blit took about 0.9 ms whether it used an opaque canvas, `copy` or double buffering.

## Where the time goes

- **The build, 3.3–4.9 ms.** Its script is spread thin. A Node profile over 240 frames (about 1.8 times the runners' time): the creatures layer 1.5 ms (`drawOne` 0.9, the ranking 0.26, `entities.at` sorting the ids of each tile 0.16), the silhouettes 0.8, `level`'s own work 0.48, `movingTiles`' own work 0.45, the redraws 0.22. The two buried levels' liquid overlays make about 640 calls to `drawOverlays` a frame that draw nothing, about 0.1 ms in Node.
- **The draw, 4.2–5.1 ms.** In a profiled run on GitHub (49450176454) the canvas's native work was drawImage 3.1 ms and the read that waits for the raster 1.4 ms a frame. In Node the draw's script is about 1.6 ms: silhouettes 0.7, the composer's hashes and ink boxes 0.5, the changed boxes 0.3.
- **The runners.** On runners whose still frame took 4.1–4.4 ms the case took 7.7–8.0 ms; on one at 5.2 ms it took 10.4 ms.

## Next

No single part is large enough to bring a slow runner's 10 ms under 8 with pictures pixel for pixel the same. The options left are each about 0.1 ms or less on the runners: the tile's ids without the sort in the ranking, overlays marked only where they draw, and the silhouette sheet written four bytes at a time. A larger cut would mean doing less work: fewer moving pictures drawn per frame at zoom 1, or a budget measured on the fast runners alone. Either is a decision for the owner.
