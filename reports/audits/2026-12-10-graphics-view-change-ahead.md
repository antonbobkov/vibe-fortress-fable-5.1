# Measurement: the graphical map's view changes made ready ahead

**Task:** T-1051 · **Date:** 2026-12-10 · **Commits measured:** base `fa49ce89` (master; branch `t1051-frames-base`), change `9308234c` (t1051-frames; the later commits change only the memory probe and the docs) · **Kind:** the frame and the memory of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built and drawn in Chromium on GitHub's runners · **Source:** [the T-1051 work file](../../docs/archive/tasks/T-1051-iso-new-view-frames.md), [the last measurement](2026-12-10-graphics-held-frames-and-layer-bytes.md)

## The answer

- **The frame that shows a turn no longer stands out.** It took 24.0 ms on the reference fortress; it now takes 4.8–5.8 ms. While the view is held, the backend makes the new view's tinted frames and base ahead, then draws a frame from it ahead. The frame that shows the view draws again only what moved since.
- **The held frames are short.** A held view's frames draw the list last drawn as it was, with no moving pass. After a turn on the reference fortress they take 1.9–9.4 ms, 1 of 40 over 8 ms, against 4.6–12.3 ms and 17 of 46. After a level down they take 2.1–5.3 ms, none over 8 ms, against 10 of 28.
- **Turns show sooner on the reference fortress.** The held frames build 480 ops a frame and draw 400, so a turn shows from frame 41 (0.68 s), not 47, and a level down from frame 24, not 29. On the played fixture a turn shows from frame 18, not 15 (0.30 s): its few layers were drawn sooner than the new view could be made ready.
- **Every frame draws less.** The composer draws again only the boxes of the pictures that changed and of the base's changes, up to half the frame, copying the base under them. The still frame takes 4.1–4.2 ms, against 5.9 ms on the base's runner, and a hauled item's 4.5–5.1 ms, against 6.6 ms. After a new season, 0–1 of 60 frames take more than 8 ms, against 6.
- **8 ms is nearly, not wholly, met.** Each run had one or two frames over 8 ms on the reference fortress (8.1–9.5 ms): a held frame that built 480 ops and drew 400, a frame whose moving pass took 3–6.5 ms, a hauled item's patch. Some runs also had single frames of 18–143 ms on either branch, the moving pass or nothing in particular taking the time: pauses of the page, not the frame's work. T-1051 stays open for the moving pass.
- **The pictures match.** The composed frame against every layer's own blit: 0 pixels differ, on both fixtures, in every run. Every iso and render golden is unchanged.

## How it was measured

`gh workflow run measure.yml -f suite=graphics` on each branch, started together. Runs: base 48536780109, change 48536793746 and 48536802765; a third change run, 48537437997, a little later. Earlier pairs of the same base against earlier commits of the change (48534889752 against 48534897305; 48535556313 and 48535573456 against 48535561245 and 48535578535) agree. The runners differ: the base's still frame took 4.5–6.7 ms across its four runs. Compare the columns of one table, not figures across runs.

## Chromium, reference fortress (1920 × 1080, zoom 3)

| Case | Base | Change (two runs) |
|---|---|---|
| still | 5.89 ms (1.99 + 3.26) | 4.08 ms (1.85 + 2.22); 4.24 ms |
| one item moved a tile each frame | 6.62 ms (2.51 + 3.66) | 4.52 ms (2.17 + 2.23); 5.06 ms |
| after a turn, held | 4.6–12.3 ms, 17 of 46 over 8 ms | 2.2–9.4 ms, 1 of 40; 1.9–8.2 ms, 1 of 40 |
| the frame that shows the turn | 24.0 ms, frame 47 | 4.8 ms, frame 41; 5.8 ms, frame 41 |
| after a level down, held | 4.6–13.4 ms, 10 of 28 over 8 ms; shown from frame 29 | 2.1–5.0 ms, none; 1.8–5.3 ms, none; shown from frame 24 |
| after a new season | 4.1–11.1 ms, 6 of 60 over 8 ms | 3.2–8.1 ms, 1 of 60; 3.4–7.4 ms, none |

## Chromium, played fixture

| Case | Base | Change (two runs) |
|---|---|---|
| still | 2.99 ms | 2.68 ms; 2.33 ms |
| one item moved a tile each frame | 4.28 ms | 3.04 ms; 2.84 ms |
| after a turn | held 2.7–7.0 ms; 12.4 ms at frame 15 | held 1.9–5.2 ms; 2.8 and 3.1 ms at frame 18 |
| after a level down | held 2.8–7.7 ms; 4.1 ms at frame 19 | held 1.3–5.4 ms; 1.5 and 1.2 ms at frame 17 |
| after a new season | 2.2–5.3 ms | 2.0–4.1 ms, one frame of 18.6 ms in one run |

## What changed

- **Held frames.** A held view's frames draw the list last drawn, as it was; only the marks are drawn again. They build the new view's layers within `ISO_HELD_BUILD_OPS_PER_FRAME` (480) ops, and the canvas backend draws them into their canvases within `ISO_LAYER_DRAW_OPS_PER_FRAME` (400, was 300), each tinted frame made counting `ISO_TINT_MADE_OPS` (5) ops.
- **Ready ahead.** Once every layer is built and drawn, the renderer hands the backend the new view's list (`DrawList.next`). The backend makes its pictures' tinted frames, `ISO_READY_TINTS_PER_FRAME` (48) a frame, then draws its base onto a canvas of its own, `ISO_READY_LAYERS_PER_FRAME` (32) layers a frame. The renderer then hands the list again, its moving pictures as they are then, and the backend draws a frame from it ahead. The next frame takes that base and that frame.
- **Boxes, not whole frames.** The composer draws a frame over the last one wherever it can: when the base changed since (a light step, a hauled item), and when pictures changed places in the order. Up to 1,024 changed pictures, their boxes over at most half the frame; a box no buried picture reaches is copied from the base, and the pictures over every layer drawn over it.
- **Ink boxes.** The renderer takes a sprite's drawn box from its layers' cuts, not from a scan of its pixels.

## Memory

The composer now keeps a second base and frame: the canvases a view drawn ahead replaced, drawn over again for the next view drawn ahead, 2.31 MB. One backend through every case of the reference fortress holds 67.16 MB: 153 kept layers 59.92 MB, the base 1.43, the frame 0.88, the spare base and frame 2.31 and 1,435 tinted frames 2.62. With the atlas's 32 MB that is about 99 MB, within the presentation's 100 MB (run 48537437997, which counts them; its frame times agree with the two above).
