# Measurement: the graphical map's frame at 4×, drawn again cell by cell

**Tasks:** T-1090, T-1051 · **Date:** 2026-12-10 · **Commits measured:** base `eb3f520b` (master; branch `t1090-frame-4x-base`), change `b981972c` and `5c28f7d2` (t1090-frame-4x) · **Kind:** the frame of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built and drawn in Chromium on GitHub's runners · **Source:** [the T-1090 work file](../../docs/archive/tasks/T-1090-iso-frame-at-4x.md), [the T-1051 work file](../../docs/archive/tasks/T-1051-iso-new-view-frames.md), [the last measurement](2026-12-10-graphics-moving-pass-and-snow.md)

## The answer

- **The 4× frame is about a third shorter, and draws a third of the pictures.** The composer now draws again only the 8 × 8 px cells that changed pictures reach, also when many pictures are buried (the 4× case is), and the renderer leaves out the moving pictures outside the view. The frame draws 347 ops, not 1,068. Against the base on the same runner, the frame at 4× takes 2.0–2.2 times the still frame, not 2.8–3.2 times.
- **8 ms is met on fast runners, not slow ones.** GitHub's runners differ by up to 1.8×: the still frame took 2.3–5.9 ms across these runs. Where the still frame takes 2.3–3.5 ms, the 4× frame takes 6.2–6.6 ms (the base: 9.0). Where it takes 4.0–4.7 ms, the 4× frame takes 8.7–10.3 ms (the base, at 5.9 ms: 16.3). T-1090 stays open.
- **What is left of the 4× frame** (V8's CPU profile in the trace, `GRAPHICS_PROFILE=1`, 6.9 ms a frame): canvas `drawImage` 2.2 ms, the one-pixel read that waits for the GPU 1.1 ms, the moving pass 1.9 ms, silhouettes 0.5 ms (`putImageData`), tinted frames made 0.4 ms. No single part is most of it.
- **The single long frames are mostly garbage collection.** Traced (`GRAPHICS_TRACE=1`), a hauled item's frame of 157 ms on the played fixture was 150 ms of a major collection, a session frame of 35 ms 29 ms of one, and a level change's 17.5 ms 14 ms. Frames of 15–20 ms with no collection come at the same frame numbers in every run (the played fixture at 4×, frames 28–29 and 46–47): a lighting step's layers built again with about 150 tinted frames made. That is frame work.
- **The pictures match.** The composed frame against every layer's own blit: 0 pixels differ, both fixtures, every run. Every golden is unchanged.

## How it was measured

`gh workflow run measure.yml -f suite=graphics` on each branch. Base 48597359890 with change 48597367185 and 48597376318 (`b981972c`) were started together; base 48607017165 with change 48607030134 and 48607023323 (`5c28f7d2`; the last failed to install Chromium and was run again a little later). Change runs 48596395181 (`b981972c`), 48605800231 and the profiled 48602277942 and 48605805810 ran alone. Traced runs: 48597383686 and 48597389278. Compare the columns of one row only together with the still frame of the same run: the runners differ.

## Chromium, reference fortress (1920 × 1080, zoom 3), median of 40 frames

| Run | Still | At 4×, no snow | At 4× in a snowfall | 4× ÷ still | Ops drawn at 4× |
|---|---|---|---|---|---|
| base 48597359890 | 2.80 ms | 9.01 ms (compose 6.4, moving 2.7) | 11.33 ms | 3.2 | 1,068 |
| base 48607017165 | 5.90 ms | 16.31 ms (compose 9.9, moving 3.6) | 19.64 ms | 2.8 | 1,068 |
| change 48596395181 | 2.31 ms | 6.15 ms (compose 4.2, moving 1.9) | 6.32 ms | 2.7 | 347 |
| change 48605800231 | 3.24 ms | 6.58 ms (3.9, 2.1) | 6.74 ms | 2.0 | 347 |
| change 48597367185 | 4.33 ms | 9.96 ms (5.5, 2.9) | 8.97 ms | 2.3 | 347 |
| change 48597376318 | 4.74 ms | 10.04 ms (5.6, 3.0) | 10.18 ms | 2.1 | 347 |
| change 48607030134 | 4.29 ms | 8.68 ms (5.0, 2.6) | 8.90 ms | 2.0 | 347 |
| change 48607023323 | 4.01 ms | 8.93 ms (5.5, 2.3) | 8.10 ms | 2.2 | 347 |

## The other cases, reference fortress (the T-1051 cases)

| Run | Still | Hauled item | After a turn, held | After a level down | After a new season |
|---|---|---|---|---|---|
| base 48597359890 | 2.80 ms, none over 8 | 3.00, 1 (30.5 ms) | 1.5–6.7, none | 0.9–3.7, none | 1.9–8.0, 1 |
| base 48607017165 | 5.90, 3 | 6.52, 3 | 3.0–11.1, 7 | 1.9–18.3, 2 | 4.9–10.7, 7 |
| change 48597367185 | 4.33, none | 4.96, 1 (11.1) | 2.0–7.7, none | 1.5–6.6, none | 3.7–10.6, 2 |
| change 48597376318 | 4.74, 1 (10.8) | 5.94, 2 (35.7) | 2.2–8.9, 1 | 1.6–7.2, none | 3.8–8.1, 3 |
| change 48607030134 | 4.29, 1 (8.5) | 4.93, none | 1.9–32.2, 2 | 1.6–31.5, 2 | 3.3–9.8, 2 |
| change 48607023323 | 4.01, 1 (8.0) | 4.18, none | 2.1–8.0, none | 1.5–5.5, none | 2.8–6.9, none |

On the played fixture the cases other than 4× stay within 8 ms in the change runs but for single frames: a hauled item's of 11–28 ms, a turn's of 8.1 ms and a new season's of 8.2–8.7 ms. Its 4× frame is unchanged at 2.7–3.0 times its still frame (4.6–8.4 ms; the base 4.3–9.4 ms): there the lighting steps' layers built again and their tinted frames take most of it, not the moving pictures.

## What changed

- **Cells.** A frame drawn over the last one draws again the 8 × 8 px cells that the boxes of the changed pictures reach, not the boxes joined round them: pictures moving all over the view draw again only round themselves. The cells are drawn under one clip; each picture that reaches them is drawn once; the base and each layer are drawn box by box, or whole under the clip when more than 12 boxes reach them.
- **Many buried pictures.** With more than 64 buried pictures the base stops below the first level with moving pictures, and the levels above are drawn over its copy. Such a frame is now drawn over the last one too, cell by cell, a changed layer above the base drawing its box again. Before, the 4× frame was drawn whole every frame.
- **Off the view.** The renderer leaves out the moving pictures wholly outside the view, and works out no redraws for a mover outside it: 1,136 ops listed became 622.
- **Silhouettes.** Each is made from its creature's body kept (which pixels are inside and on its outline), and drawn on a canvas let go by another of its size, its context kept with it: a canvas made costs about ten times one drawn on again.
