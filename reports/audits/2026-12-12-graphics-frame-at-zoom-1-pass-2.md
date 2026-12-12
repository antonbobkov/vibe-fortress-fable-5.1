# The graphical frame at zoom 1, second pass — 2026-12-12

**Task:** T-1115 (second pass) · **Branch:** t1115-zoom1-pass2 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader; the case `at 4× at zoom 1`: the reference fortress at 1920 × 1080, the game at 4×, 60 frames, the median of the last 40), and with `-f perf_env=GRAPHICS_PROFILE=1` for the V8 profile.

## Result

Not within 8 ms yet. The zoom-1 frame on the two final runs:

| Run (still frame, static layers alone) | Zoom 3 at 4× | Zoom 1 at 4× = build + draw | Played, zoom 1 at 4× | Pixels differ |
|---|---|---|---|---|
| 49003485235 (3.21 ms, 1.04) | 5.43 | 11.53 = 3.56 + 7.79 | 3.32 | 0 in 33 frames |
| 49003477787 (3.92 ms, 1.45) | 7.65 | 14.23 = 4.25 + 10.16 | 4.36 | 0 in 33 frames |

The first pass ([2026-12-10](2026-12-10-graphics-frame-at-zoom-1.md)) measured 13.90 ms on a runner whose still frame took 3.41 ms and 15.07 ms on one at 3.73 ms. On runners alike, the frame is 1.5–2.5 ms shorter, nearly all of it in the draw. The runners differ by up to twice from one run to the next: on the fastest of the pass (its still frame 2.39 ms, run 49000124258) the frame with every level in the base took 8.35–8.78 ms over the same world loaded again, 0 pixels differ in 69 frames; on the slowest 14.

The second run's atlas build case failed on its budget (1,508 ms cold against 1,500) on the slow runner; nothing in the atlas changed.

## What the profile showed (first-case frame, V8 profile, the slow runner of the pass)

- **The buried pictures' rule.** At zoom 1 the levels below the view's top hold 48–125 moving pictures. Past 64 the base stopped below the first level with moving pictures, so every changed cell copied the base and drew 54 layers over it, box by box. Measured on the same runner with fresh worlds, holding every level in the base and drawing only the cells buried pictures reach from the background up was faster: 8.35–8.78 ms against 9.16–10.57 ms.
- **New canvases.** Each silhouette was a canvas of its own (about 47 drawn a frame, most new while creatures move); each new run of a creature's layers too (up to 24 a frame). A canvas made, its first clear and its context cost 40–100 µs each in SwiftShader; a picture drawn on a page canvas and read in the same frame waited for the page (21 µs a draw against 1.4 µs once the frame's new runs were drawn before it).
- **What is left, by the profile:** the canvas draws themselves about 4.5 ms (the frame blitted to the screen 1.1–1.9 ms of it; the layers drawn again under the buried pictures' cells about 2.7 ms; about 235 tinted frames 0.6–0.8 ms); the moving pass 3.3–4.3 ms (`movingTiles` and the fluids layer asked on every shown tile, the creatures 1.1 ms, the silhouettes' pixels 1.2 ms of shapes new each frame); new tinted frames 0.4–0.9 ms (eight a frame, each a canvas made and its pixels put).

## What changed

- **The buried pictures are marked by 8 px cell**, not joined box by box: however many there are, each costs its cells, and the base stops below them only when their cells cover more than a quarter of the frame (the rule of more than 64 is gone). The reference fortress at zoom 1 now keeps every level in its base.
- **Silhouettes and runs lie on shared page canvases** (`src/render/iso/canvas-pages.ts`): shelves on three 256 × 256 pages for silhouettes, written into a copy in memory and put once a page a frame; three 512 × 512 pages for runs, drawn on before the frame is drawn so it does not wait for a page between its draws. A full set of pages empties its next page (not one used in the frame); a silhouette with no room is drawn from a canvas of its own, a run past the frame's share from the scratch canvas as before.
- **An op at full opacity no longer sets the opacity twice.** Filling the map's rect only where the frame's blit does not cover it saved little and broke the rule that the map rect is painted before its cells (T-929): kept as it was.

Tried and not kept: drawing the changed cells box by box with a clip each (more draws, slower, and five pixels off by one); CPU-backed canvases (`willReadFrequently`) and a one-pixel read after each layer drawn (no change).

## Pictures

No pixel changes: the composed frames equal a backend drawing every layer and op in every frame compared, and the raster backend (goldens, screenshots) is untouched.
