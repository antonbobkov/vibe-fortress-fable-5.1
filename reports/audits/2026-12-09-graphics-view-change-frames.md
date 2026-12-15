# Measurement: the graphical map's frames after a view change

**Task:** T-1051, with T-1044, T-1036 and T-1047 · **Date:** 2026-12-09 · **Commits measured:** base `f410ece8` (master; branch `t1051-iso-render-base`), change `a2149edf` (t1051-iso-render) · **Kind:** the frame of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built in Node and built and drawn in Chromium, on GitHub's runners · **Source:** [the T-1051 work file](../../docs/archive/tasks/T-1051-iso-new-view-frames.md)

## The answer

- **A turn no longer stalls.** The game's map holds the view it last drew while the new view's layers are built, four layers or 500 ops a frame, and shows the new view whole once they are all built. On the reference fortress the first frame after a quarter turn takes 21.1 ms in Chromium, down from 94.6 ms. The 26 frames the view is held take 7.3–25.9 ms, and the new view shows from frame 27, about 0.45 s at 60 Hz.
- **A level down holds the view for 22 frames** at 7.7–14.6 ms each, down from 30.4 ms for the first frame. A new season's frames take 6.7–11.0 ms, down from 9.5–21.2 ms.
- **The 8 ms is not met yet.** The builds alone take up to 10.8 ms in Node in these frames. In Chromium each frame that builds layers also draws their canvases, which roughly doubles its cost. T-1051 stays open; its work file says what is left.
- **A hauled item costs less.** A chunk whose column has not changed is built again from its old layer, with only its tiles' items drawn again. The moved frame takes 8.3 ms, down from 9.3 ms, and the still frame 7.3 ms against 6.6 ms. The still frame has 64 more moving ops (894), most likely from the pictures drawn again over movers that now include T-1047's marks.
- **The pictures match.** The composed frame against every layer's own blit: 0 pixels differ in 15 frames, on both fixtures.

## How it was measured

`gh workflow run measure.yml -f suite=graphics`, as in [the T-968 measurement](2026-12-08-graphics-frame-budget.md). The change measures 30 frames after each view change instead of 10, with a paced renderer like the game's map. It also prints the frame from which the new view shows. Runs: base 48282364597, change 48287348837.

## Chromium, reference fortress (1920 × 1080, zoom 3)

| Case | Base | Change |
|---|---|---|
| still | 6.6 ms (2.4 + 4.2) | 7.3 ms (2.8 + 4.3) |
| one item moved a tile each frame | 9.3 ms (4.6 + 4.6) | 8.3 ms (3.7 + 4.4) |
| after a turn | 94.6, 36.0, 39.2, 29.0, 12.2, 9.8, 9.3, 11.0, 8.4, 7.9 | 21.1, 14.8, 9.5, 7.9, 7.9, 10.0, 9.6, 20.5, 22.4, 8.6, … max 25.9; shown from frame 27 |
| after a level down | 30.4, 12.4, 13.7, 9.3, 2.1, … | 7.7, 9.2, 14.6, 11.8, 8.9, … max 14.6; shown from frame 23, then 2.0 |
| after a new season | 11.1, 14.3, 14.1, 11.3, 15.4, 18.0, 21.2, 15.4, 9.5, 9.8 | 7.9, 8.4, 11.0, 9.9, 9.0, 7.4, … 6.7–11.0 |

## Chromium, played fixture

| Case | Base | Change |
|---|---|---|
| still | 3.5 ms | 3.3 ms |
| one item moved a tile each frame | 5.5 ms | 3.7 ms |
| after a turn | 33.3, then 3.0–5.0 | 3.1–10.0; shown from frame 11 |
| after a level down | 17.4, 7.6, 7.3, 11.3, then 1.4 | 3.8–7.9; shown from frame 16, then 1.1 |
| after a new season | 3.1–7.9 | 2.9–6.0 |

## Node, reference fortress (the list's build alone)

| Case | Base | Change |
|---|---|---|
| still | 4.72 ms | 4.46 ms |
| one item moved a tile each frame | 7.00 ms | 5.57 ms |
| after a turn | 83.83, 18.92, 9.21, then 3.8–7.1 | at most 10.84 |
| after a level down | 26.03, then 0.7 | at most 7.88 |
| after a new season | at most 20.30 | at most 9.08 |

## What is left

- In Chromium, drawing a built layer's canvas costs about as much as building it. While the view is held, the frames that build the largest layers take 18–26 ms. The canvas draws need spreading, or a cheaper draw (smaller canvases, or drawing off the main thread).
- When the new view shows, the frame composer repaints the whole frame.
- The still frame, at 7.3 ms, leaves less than a millisecond for a hauled item.
