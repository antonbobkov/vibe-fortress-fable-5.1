# Measurement: the graphical map's held frames, and its kept layers by bytes

**Task:** T-1051, T-1054 · **Date:** 2026-12-10 · **Commits measured:** base `91d36e65` (master and the frame probe; branch `t1051-render-frames-base`), change `71804513` (t1051-render-frames) · **Kind:** the frame and the memory of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built and drawn in Chromium on GitHub's runners · **Source:** [the T-1051 work file](../../docs/archive/tasks/T-1051-iso-new-view-frames.md), [the T-1054 work file](../../docs/archive/tasks/T-1054-iso-layer-canvas-bytes.md)

## The answer

- **The kept layers fit the budget.** The canvas backend now keeps at most 60 MB of layer canvases, least recently used out. One backend through every case of the reference fortress kept 141 layers of 59.95 MB, down from 210 layers of 88.41 MB. With the atlas's 32 MB and the composer's 2.3 MB, that is about 97 MB, within the presentation's 100 MB.
- **A held view's frames are shorter.** The layers built for a held turn are drawn into their canvases 300 ops a frame, not all in the frame they are listed. After a turn on the reference fortress, the held frames take 5.5–13.0 ms, down from 6.7–23.5 ms. The frame that shows the new view takes 19.6 ms, and the view shows from frame 47 instead of 27, about 0.8 s at 60 Hz instead of 0.45 s.
- **The still frame is shorter.** The moving pass now visits only the tiles each moving layer names. The composer keeps the frame canvas and draws again only the boxes of the moving pictures that changed. The reference fortress's still frame takes 6.0 ms, down from 6.8 ms, and a frame with a hauled item 7.5 ms, down from 7.9 ms. On the played fixture the still frame takes 3.1 ms, down from 3.2 ms.
- **8 ms is still not met everywhere.** On the reference fortress, 34 of the 60 frames after a turn take more than 8 ms, and so do 15 after a level down and 9 after a new season. In each of them the moving pass takes about 2 ms and the compose about 3 ms before any layer is built or drawn. T-1051 stays open.
- **The pictures match.** The composed frame against every layer's own blit: 0 pixels differ in 15 frames, on both fixtures. Every iso golden is unchanged.

## How it was measured

`gh workflow run measure.yml -f suite=graphics` on each branch, at the same time. The suite's page is now cross-origin isolated, so the clock reads to 5 µs instead of 100 µs. It prints each frame's parts: the builds, the moving pass, the held layers' drawing, the compose and the tinted frames made. The change times 60 frames after each view change; the base times 30. Runs: base 48508427662, change 48508433632.

## Chromium, reference fortress (1920 × 1080, zoom 3)

| Case | Base | Change |
|---|---|---|
| still | 6.76 ms (2.66 + 4.05) | 6.02 ms (2.07 + 4.06) |
| one item moved a tile each frame | 7.87 ms (3.59 + 4.18) | 7.46 ms (2.86 + 4.59) |
| after a turn | 6.7–23.5 ms, 20 of 30 frames over 8 ms; shown from frame 27 | 5.5–13.0 ms while held, 19.6 ms at frame 47; 34 of 60 over 8 ms |
| after a level down | 6.6–13.3 ms; shown from frame 23 | 5.2–12.7 ms while held; shown from frame 29 |
| after a new season | 5.2–10.5 ms, 6 of 30 over 8 ms | 4.8–10.3 ms, 9 of 60 over 8 ms |
| kept layers, one backend through every case | 210 layers, 88.41 MB | 141 layers, 59.95 MB |
| tinted frames kept | 512, 0.52 MB | 1,447, 2.62 MB |

## Chromium, played fixture

| Case | Base | Change |
|---|---|---|
| still | 3.21 ms | 3.06 ms |
| one item moved a tile each frame | 3.67 ms | 4.46 ms (the static layers alone 1.91 ms against 1.29) |
| after a turn | 2.6–9.4 ms; shown from frame 11 | 2.1–10.3 ms; shown from frame 15 |
| after a level down | 1.1–7.2 ms; shown from frame 16 | 1.4–7.7 ms; shown from frame 19 |
| after a new season | 2.6–7.7 ms | 2.1–7.3 ms |
| kept layers, one backend through every case | 136 layers, 52.22 MB | 136 layers, 52.22 MB |

Earlier runs of the same commits on other runners differed by up to 1.5 ms a frame: the still frame of the base took 7.45 ms in run 48500265292. Compare the columns of one table, not figures across runs.

## What the parts show

- **The frame that shows a turn** makes about 100 tinted frames, 85 µs each, and draws every layer of the new view into the base. The tint cache now keeps 2,048 tinted frames, so a turn back to a view drawn before makes few.
- **A held frame** builds 300 ops (about 0.8 ms) and draws 300 ops of the built layers into their canvases (2–3 ms with their tinted frames). Before, a layer was built with no cap on the layers' count apart from four a frame, and every built layer's canvas was drawn in the frame it was listed: 7–10 ms for the large ones.
- **The compose** draws again only the boxes of the moving pictures that changed. On the reference fortress a still frame draws 578 ops, against 894 to draw every moving picture. Water and creatures change some picture in most frames, and every few frames more than a quarter of the frame, which draws the frame whole.
