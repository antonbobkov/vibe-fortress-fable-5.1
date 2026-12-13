# The graphical frame at 4×, second pass — 2026-12-12

**Task:** T-1090 · **Branch:** t1090-frame-4x (from `master` @ `6b773828`) · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader; the reference fortress at 1920 × 1080, the game at 4×, 60 frames, the median of the last 40), with `-f perf_env=GRAPHICS_PROFILE=1` for V8's profile; and the simulation's ticks in Node on the reference fixture, locally (a probe, not kept).

## Why the play-test's 4× was 26 fps

[Play-test 6](2026-12-12-graphics-playtest-6.md) found the reference fortress at 4× at 26 fps, its worst frame 383 ms, long tasks 4.6 s of 8 s. That is the simulation, not the map:

- The measurement now times the world's ticks run before each frame (at 4×, 80 a second: 1⅓ a frame at 60 Hz) beside the frame. In Chromium on the reference fortress the ticks take 6.7–7.3 ms a frame (median) and the frame 7.6–8.5 ms; the worst ticks of a case 20–103 ms, the frame's worst 11–14 ms.
- In Node the reference fortress's average tick is about 9.3 ms (the target is 6). At 80 ticks a second that is about 740 ms of every second, leaving room for about 26 frames: the play-test's figure.
- Every 50th tick takes 40–220 ms, nearly all in 13 items' hauling (`bestFor` / `slotFor`, `clearAside` / `asideTile`, the stockpiles' scans). A frame that runs one, with the frame loop's catch-up ticks or a collection, is the play-test's hitch. Filed: [T-NEW reference-4x-ticks](../../docs/archive/tasks/T-1153-reference-4x-ticks.md).

## The frame at 4× (the map alone)

| Run (still frame) | Zoom 3 at 4× | Zoom 4 at 4× | Zoom 1 at 4× | Played fixture at 4× (its worst) | Pixels differ |
|---|---|---|---|---|---|
| base 49027344761, profiled (5.10 ms) | 7.58 (4.60–13.30) | — | 12.65 | 5.08 (12.78) | 0 |
| base + timing 49027931160, profiled (5.27) | 8.48 (4.96–12.93) | 5.86 | 13.98 | 5.24 (13.76) | 0 |
| change 49034938846, profiled (5.19) | 8.52 (5.45–13.59) | 6.02 | 12.92 | 4.76 (11.87) | 0 |
| change 49034941336 (5.83) | 7.77 (5.50–12.41) | 5.58 | 12.06 | 4.27 (20.12) | 0 |
| change 49035428453 (4.73) | 7.17 (3.62–9.70) | 4.73 | 10.77 | 4.11 (10.67) | 0 |

The runners in this set were slow ones (still frames 4.7–5.8 ms; T-1115's runs were 3.2–3.9). Against its own still frame the 4× frame is 1.3–1.6 times it; the zoom-4 frame (the most zoomed-in view, fewer pictures in view) is 0.95–1.15 times it, within 8 ms on every run.

Where the profiled zoom-3 frame's 7.4 ms went (base): `drawImage` 1.6 ms, the measurement's one-pixel read (its wait for the drawing) 1.4 ms, the moving pass 1.8 ms (the layers asked on the movers' tiles 0.9, the creatures 0.6), the composer's cells drawn again 0.7 ms, and **the levels next to the view built and drawn ahead 1.3 ms** (`buildAhead` 0.65, `drawAhead` 0.67, about 480 ops a frame). The last is a renderer made fresh for each case building the views a level up and down within its budget (`ISO_AHEAD_BUILD_MS`, `ISO_AHEAD_DRAW_MS`): in a game it ends some seconds after the view settles, but it runs through all 60 frames of a case. New tinted frames were 0.4–0.5 ms a frame (7 a frame, each a canvas made, its context and its pixels put).

## What changed

- **Tinted frames on shared pages** (`src/render/iso/tint-sheet.ts`): six pages of 512 × 512 px, written into a copy of each page in memory and put once a page, before the frame draws from them (the frame's moving pictures and marks, a layer drawn into its canvas, the held view's ops of the frame, the tinted frames made ready ahead). No canvas is made for a tinted frame; one with no room goes to the tint cache's canvases as before. The played fixture's frames that tint many again (76–83 new in a frame) took 11.9–13.8 ms and take 10.4–11.9 on a runner of the same speed; `getContext` (0.19 ms a frame) left the 4× profile and `putImageData` went from 0.21 to 0.09 ms. Memory: 4–8 MB of pages and copies where the canvases took 1.1–2.2 MB, at most 12 MB.
- **The measurement** times each case's ticks (`the world's ticks before it`, and `with the frame`), and adds the game at 4× at zoom 4 with its profile.

## Verdict

The 4× frame at zoom 3 is within 8 ms on the two runs without the profiler (7.77 and 7.17 ms; the profiled run, whose sampling adds to every frame, 8.52), and the zoom-4 frame on every run: T-1090's budget is met. What is left of the frame at 4× is spread thin (no part over 2 ms) and within what the runners differ by. The game at 4× on the reference fortress stays slow until its ticks are cheaper: T-NEW reference-4x-ticks. Zoom 1 at 4× stays with T-1115.

## Pictures

No pixel changes: the composed frames equal a backend drawing every layer and op in every frame compared (0 pixels in 41 frames, each run), a unit test draws a fixture's view from the pages and from canvases of their own with the same pixels, and the raster backend (goldens, screenshots) is untouched.
