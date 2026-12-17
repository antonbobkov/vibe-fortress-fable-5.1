# T-1334 — moving the map and changing level are slow on a strong computer

**Closed:** 2026-12-17.

## Why

The owner (2026-12-17): "performance is still bad, even on a strong computer ... Moving the map around is slow, switching level is slow." The Measure suite reads 16.7 ms frames, so it misses what a player has.

## What was measured

`test/perf/pan-and-level.spec.ts` drives the release build like a player does. It loads the reference fortress (year 3) through the Load screen's import and runs the game at normal speed in graphics mode at 1920 × 1080. It runs in a headed Chromium with the machine's GPU (`GRAPHICS_GPU=1 --headed`). At zoom 1 and 2, at the save's level and five levels below it, it does these in turn:

- holds each arrow key (with the browser's key repeat);
- drags the map with the middle button;
- presses one `<` and one `>`, then five of each in quick succession.

| Case (reference fortress, zoom 1–2, GPU) | As it is | Without the readbacks (cause 1) |
|---|---|---|
| Held arrows: p95 of the cases / worst frame | 1083 / 1454 ms | 37 / 58 ms |
| Drag: p95 / worst | 657 / 721 ms | 28.5 / 39 ms |
| One level change: worst frame / key to next frame, worst | 1262 / 741 ms | 35 / 66 ms |
| Five quick level changes: worst frame / key to frame, worst | 6548 / 8071 ms | 61 / 37 ms |
| Still, underground at zoom 1: median frame | 94 ms | 16.6 ms |

The worst cases are underground at zoom 1, and at zoom 2 on the surface (held arrows at zoom 2: 270 ms frames, 4 fps). At the surface at zoom 1 the frames stayed mostly near 16.7 ms, with p95 of 25–33 ms.

## Causes, ranked

1. **Forced one-pixel readbacks, which stall the GPU**
   - What happens: after drawing a held view's layers into their canvases (`backend-canvas.ts` `drawHeldOps`), and after the composer's base and frame drawn ahead (`backend-composite.ts` `prepare` / `frameAhead`), the backend calls `getImageData(0, 0, 1, 1)` to finish the drawing within the frame. On a GPU canvas, each call flushes the GPU and waits for it to finish.
   - Cost: the trace shows 360–1320 ms of `getImageData` per long frame.
   - Second effect: the held drawing is paced by the clock (`ISO_HELD_DRAW_MS`), so the measured rate collapses to the 60-op minimum a frame. A level change then takes up to 8 s to show, and every frame of it is a long one.
   - Fix: no blocking readback on an accelerated canvas. Either skip it, or flush without waiting (draw the canvas into a 1 × 1 scratch canvas).
   - Win: the whole table above.
   - Risk:
     - Pictures do not change; the readbacks never touch pixels.
     - On a software canvas (the CI runners, a machine without a GPU), Chromium replays a canvas's recorded drawing when it is first used. That cost would move into the first frame that shows the layer, the long frame after a turn that T-1051 removed. Mitigation: keep the finish there as a non-blocking blit, which costs the same on software and nothing on a GPU. Check with the Measure suite.
2. **Every input draws whole frames at once**
   - What happens: a key press draws the frame twice (`pan` / `changeZ` call `render()`, then `handleKey` does too), on top of the frame loop's own frame. A pointer move draws one extra frame.
   - Cost:
     - a held arrow: 414 ms a second of `keydown` dispatch;
     - a drag: 193 ms a second of `mousemove`;
     - measured with cause 1 still in place.
   - Fix: an input marks the frame owed, and the frame loop draws it. An input that comes before that frame draws the owed one first; the test hook does the same before it reads the screen. Unit tests have no frame loop, so they keep drawing at once.
   - Expected win: about a third of the main thread's work while keys are held, and a fifth during a drag.
   - Risk: low to medium. An e2e test that reads the screen right after a key could see an old screen. The hook flushes the owed frame to cover this.
3. **A level change's picture is slow to come at zoom 1** (measured after cause 1: 500–680 ms for a level down, about 80 ms up)
   - What happens: the new level's layers are built and drawn over the frames while the old picture is held, at most `ISO_HELD_BUILD_MS` (2 ms) of building and `ISO_HELD_DRAW_MS` (2 ms) of drawing a frame. On a strong machine a frame has about 8 ms to spare.
   - Fix: spend the frame's spare time on a held view, measured on the clock against the frame's budget; keep the small steps on a slow machine.
   - Expected win: a level change at zoom 1 shown within about 150 ms.
   - Risk: low to medium. The frames of the change get longer, up to the budget.
4. **The remaining long frames of a pan at zoom 1 on the surface** (p95 35 ms, worst 58 ms, without cause 1)
   - What happens:
     - The composer's base canvas reaches only 64 px past the view, and a pan out of it draws the base again whole.
     - New ground entering the view is built at once.
   - Fix:
     - Scroll the base: keep the part still in view and draw only the strips that came into it, as the changed boxes are already drawn.
     - Possibly build the entering chunks paced, with the background standing in.
   - Expected win: to be profiled after 1 and 2; likely the p95 under 25 ms.
   - Risk: medium. The composer's pictures must stay pixel-identical, and the composer's tests check them.

## Step 1 measured (cause 1 fixed: the canvas is finished by drawing it into a pixel of the backend's own)

The same cases headed on this machine's GPU, at zooms 1 to 3, the surface and underground, arrows held 2.5 s:

| Kind of case | p95 of the cases' p95 | Worst frame | Frames over 33 ms | Level key to the new level's picture |
|---|---|---|---|---|
| Held arrows | 32.6 ms | 58 ms | 36 of 3,624 | — |
| Drag | 30.4 ms | 33 ms | 0 of 912 | — |
| One level change | 24.4 ms | 51 ms | 2 of 730 | median 82, worst 650 ms |
| Five quick level changes | 25.4 ms | 61 ms | 4 of 1,131 | median 44, worst 682 ms |
| Still | 24.3 ms | 33 ms | 0 of 899 | — |

Before, at zooms 1 and 2: held arrows up to 1,454 ms a frame, a drag 721 ms, a level change 1,262 ms, quick level changes 6,548 ms, and underground at zoom 1 still frames of 94 ms.

## Step 2 measured (causes 2 and 3 fixed)

- An input's frame is owed and drawn by the frame loop: `keydown` dispatch while an arrow is held fell from 414 to 4 ms a second.
- A held view's budgets were raised: `ISO_HELD_BUILD_MS` 2 → 5, `ISO_HELD_BUILD_OPS_PER_FRAME` 480 → 1,600, `ISO_HELD_DRAW_MS` 2 → 4, `ISO_LAYER_DRAW_OPS_PER_FRAME` 400 → 1,600, `ISO_READY_DRAW_MS` 2 → 4.

| Kind of case | p95 of the cases' p95 | Worst frame | Frames over 33 ms | Level key to the new level's picture |
|---|---|---|---|---|
| Held arrows | 25.2 ms | 55 ms | 5 of 3,617 | — |
| Drag | 23.1 ms | 28 ms | 0 of 903 | — |
| One level change | 25.1 ms | 26 ms | 0 of 723 | median 87, worst 229 ms |
| Five quick level changes | 24.8 ms | 86 ms | 3 of 1,108 | median 78, worst 272 ms |
| Still | 23.8 ms | 28 ms | 0 of 899 | — |

## Step 3 (cause 4: the base scrolled on a pan)

- A pan out of the base's canvas keeps the pixels the new place shares, moved on the base's own canvas, and draws only the strips that came into it. The base is drawn again whole only when changed boxes on the canvas are more than 48 or cover more than half of it. Before, the limit was 12 boxes, which a pan bringing a row of chunks' layers in and taking one out exceeded.
- The pixels are the same: `test/unit/render/iso/base-scroll.test.ts` pans each way past the margin, comparing every frame with a whole drawing. The base is drawn whole once, at the first frame; without the scroll it was six times.
- On this machine's GPU it made no difference beyond noise. Two runs each way, held arrows at zooms 1–2 on the surface and underground:

  | | Held arrows p95 | Frames over 33 ms | Drag p95 |
  |---|---|---|---|
  | With the scroll | 26.9 / 27.1 ms | 6 / 9 | 26.2 / 25.4 ms |
  | Without | 27.9 / 27.3 ms | 7 / 6 | 25.2 / 25.2 ms |

  A GPU blits a whole base cheaply. It is kept for machines that draw with no GPU, where the base drawn whole is CPU work: the runners measure this case so.

## On the runners (software canvases, the graphics suite)

| Kind of case | After step 1 (50095184999) | After steps 2 and 3 (50115035125) |
|---|---|---|
| Held arrows | p95 37.9 ms, worst 56 ms, 108 frames of 3,575 over 33 ms | p95 29.9 ms, worst 41 ms, 20 of 3,597 |
| Drag | p95 32.4 ms, worst 40 ms, 10 of 908 | p95 26.9 ms, worst 33 ms, 1 of 908 |
| One level change: to the picture | median 108, worst 442 ms | median 132, worst 298 ms |
| Five quick level changes: to the picture | median 46, worst 564 ms | median 73, worst 643 ms |

The frame bench's frames after a turn and after a level down kept within the budget (0.96× and 0.69× at the longest). The first season held: surface p95 25.8 ms, hall 19.0 ms.

## SwiftShader's GPU path on the runners

`GRAPHICS_GPU=swiftshader` draws through Chromium's GPU path on SwiftShader. Before the fixes it showed the stall: pan worst 5.1 s, still frames underground of 86 ms (50100882342).

After the fixes it was no better (50102644955). Its profile (50105309270) shows why: the main thread is idle through frames of 6 s, waiting for the GPU process, whose CPU stands in for a GPU. So it models a very slow GPU and nothing a player has.

The stall's class is held off by `held-finish.test.ts`: no read of a pixel while a held view is drawn. The Measure case tracks the frames on the runners' software canvases.

## Why Measure missed it

- **No GPU on the runners.** Chromium's canvases there are software, where a one-pixel readback costs next to nothing, so cause 1 does not exist there. Remedy: try Chromium's GPU canvas on SwiftShader on the runners (`--use-angle=swiftshader --enable-unsafe-swiftshader`), so a readback costs a GPU round trip.
- **A backend bench, not the game.**
  - `graphics-frame-page.ts` times the draw-list build and draw alone, at a fixed camera, mostly at zoom 3.
  - It times no input, so it has none of cause 2.
  - Its level change counts the frames, not the time until the new level shows.
- **New cases:** `pan-and-level.spec.ts` runs in the graphics suite. It covers held keys, a drag, one level change and quick level changes, at zoom 1–3, on the surface and underground. For each it reports the frames, the time from key to picture, and a trace by kind of work.

## Tests

- `pan-and-level.spec.ts` in the Measure suite (graphics), with a p95 bound once the fixes are in.
- Unit tests:
  - for the finish of a held view's drawing without a readback;
  - for an input's frame being owed and drawn once.
- Goldens and world hashes unchanged.
