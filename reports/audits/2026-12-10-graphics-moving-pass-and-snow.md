# Measurement: the graphical map's moving pass, held frames by time, and the staggered snow

**Tasks:** T-1051, T-1075 · **Date:** 2026-12-10 · **Commits measured:** base `ec1de255` (master; branch `t1051-moving-base`), change `0781d098` (t1051-moving) and `0af5d057` (the same with a 4× case without snow) · **Kind:** the frame of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built and drawn in Chromium on GitHub's runners · **Source:** [the T-1051 work file](../../docs/archive/tasks/T-1051-iso-new-view-frames.md), [the T-1075 work file](../../docs/archive/tasks/T-1075-iso-snow-stagger.md), [the last measurement](2026-12-10-graphics-view-change-ahead.md)

## The answer

- **The moving pass is cheaper.** It took 1.9–2.9 ms a frame on the reference fortress; it now takes 1.1–1.6 ms. It asks the overlays only on the tiles with liquid on them and the plants only on their crops and stumps. Each mover's redraws of the pictures around it are kept while nothing changes, and each dwarf's pictures while its gear is the same. In Node, a still frame's build fell from 2.73 to 1.81 ms (profiled).
- **The held frames stay under 8 ms.** With the game's clock, a held frame stops building after 2 ms, and the backend draws as many held ops as fit in 2 ms. After a turn, no held frame of four runs went over 8 ms (the base: 1 of 40, 8.4 ms). The turn now shows from frame 41–47 (0.70–0.78 s), not 41: a slow runner builds less a frame.
- **8 ms is still not met on every run.** The new season had 2 of 60 frames at 8.4–8.7 ms in one run of four. Single frames of 15–350 ms came on both branches (a hauled item, a still frame), the moving pass or nothing in particular taking the time: pauses of the page.
- **The staggered snow adds 1–3 ms a frame at 4×.** On the reference fortress the game at 4× already takes 9.6–11.1 ms a frame with no snow, nearly all of it the composer drawing about 1,000 moving pictures. A snowfall adds 1.3–2.8 ms on the mean: the stage builds (within the 300 ops a frame) and the composer drawing their boxes again.
- **The pictures match.** The composed frame against every layer's own blit: 0 pixels differ, both fixtures, every run. Every golden is unchanged: a fresh renderer draws the snow as it lies.

## How it was measured

`gh workflow run measure.yml -f suite=graphics` on each branch. Base 48552314643 and change 48552320786, 48552326101 were started together; change 48553206249 and 48553213585 (with the 4× case without snow) a little later. An earlier pair (base 48548692324 against 48548697073 and 48548701792, before the held build kept a step a frame) agrees, apart from one held frame of 18–23 ms after a level down in each change run, which the later runs did not repeat. The runners differ: compare the columns of one row, not figures across runs.

## Chromium, reference fortress (1920 × 1080, zoom 3)

| Case | Base | Change (two runs) | Change, later (two runs) |
|---|---|---|---|
| still | 4.08 ms, moving 1.9 | 3.71 ms, moving 1.5; 4.51 ms, 1.5 | 3.36 ms, 1.3; 2.69 ms, 1.1 |
| one item moved a tile each frame | 5.24 ms, moving 2.9; 3 of 40 over 8 ms | 4.45 ms, 1.5, none; 5.10 ms, 1.6, 1 (15.2 ms) | 3.89 ms, none; 2.99 ms, 1 (27.2 ms) |
| after a turn, held | 2.6–8.4 ms, 1 of 40 over 8 ms | 1.9–7.2 ms, 0 of 44; 2.5–7.5 ms, 0 of 46 | 1.9–7.8 ms, 0 of 43; 1.6–7.2 ms, 0 of 41 |
| the frame that shows the turn | 5.5 ms, frame 41 | 4.4 ms, frame 45; 5.9 ms, frame 47 | 3.9 ms, frame 44; 3.2 ms, frame 42 |
| after a level down, held | 2.0–5.1 ms, none; frame 24 | 1.9–5.9 ms, none; 2.7–6.4 ms, none; frame 25 | 1.8–4.9 ms; 1.4–3.9 ms; frame 25 |
| after a new season | 3.4–8.4 ms, 2 of 60 over 8 ms | 3.0–6.7 ms, none; 3.9–8.7 ms, 2 | 2.6–6.2 ms, none; 2.1–7.2 ms, none |
| at 4×, no snow | — | — | 11.09 ms (compose 7.5); 9.61 ms (6.3) |
| at 4× in a snowfall | — | 12.98 ms (compose 7.1); 15.36 ms (8.9) | 13.84 ms (8.6); 11.26 ms (7.5) |

At 4× in a snowfall 8 chunks an hour change on the view's level (one every 6 ticks), each built again at its 3 stages and the chunks across the edges its tiles lie on: about 224 ops of builds a frame on the mean, within `ISO_LAYER_BUILD_OPS_PER_FRAME`.

## Chromium, played fixture

| Case | Base | Change (two runs) |
|---|---|---|
| still | 2.65 ms | 2.02 ms; 2.99 ms (one frame of 233 ms) |
| one item moved a tile each frame | 2.82 ms | 2.74 ms; 3.85 ms |
| after a turn, held | 2.0–4.7 ms, none; frame 18 | 1.6–6.1 ms, none, frame 20; 2.6–6.1 ms, none, frame 19 |
| after a new season | 1.7–6.0 ms, none | 1.6–4.2 ms; 2.2–5.4 ms, none |
| at 4×, no snow / in a snowfall (later runs) | — | 6.04 / 3.36 ms; 4.76 / 2.63 ms |

On the played fixture the snowfall comes after the 4× case, on a world played on: its creatures had gone out of view, so it draws fewer moving pictures than the case without snow.
