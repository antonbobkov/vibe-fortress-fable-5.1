# Measurement: the graphical map's frame, fewer objects made and tinted frames spread

**Tasks:** T-1051, T-1090 · **Date:** 2026-12-10 · **Commits measured:** base `9740653b` (master `09401c76` with the measurement's tooling only; branch `t1051-alloc-base`), change `2938bc08` (t1051-alloc; allocations also at `8e2b5b60`) · **Kind:** the frame of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built and drawn in Chromium on GitHub's runners · **Source:** [the T-1051 work file](../../docs/archive/tasks/T-1051-iso-new-view-frames.md), [the T-1090 work file](../../docs/archive/tasks/T-1090-iso-frame-at-4x.md), [the last measurement](2026-12-10-graphics-frame-at-4x.md)

## The answer

- **The frame makes a third fewer objects.** V8's sampled heap profile of each case: the reference fortress's still frames 159 → 104 MB over 60 frames, a session 354 → 266 MB, the played fixture's session 198 → 134 MB. The 4× cases fall less (545 → 480 MB): most of what they make is the simulation's, not the map's (below).
- **That did not make major collections rarer.** Traced, a whole run has 12–16 major collections in the base and 13–14 in the change; minor ones 264–285 in both. Within the measured frames a major collection lands in 3–6 of the cases a run, in the base and the change alike, at places that differ from run to run; minor ones cost 0.0–0.3 ms a frame. What the page holds besides the JS heap (canvases, the measurement's two full-frame reads every tenth frame) and the simulation's allocations set when they come.
- **A lighting step's tinted frames are now made over the frames its layers are built in.** The played fixture's frames at 4× of 19–22 ms on a runner whose still frame took 3.6 ms (a lighting step, about 150 tinted frames made in the frame its layers were first drawn) take 12–13 ms on a runner of the same speed, with about 80 made in them; on a fast runner 9.1–9.4 ms.
- **The gap left is smaller than the runners' spread.** GitHub's runners differ by about 1.5× within one set of runs started together (the still frame took 2.3–4.9 ms). Measured against its own still frame, the 4× frame takes 2.1–2.3 times it in both the base and the change; the reference fortress's 4× frame is within 8 ms on fast runners (5.3 ms where the still frame takes 2.3 ms) and 7.1–7.7 ms with frames over 8 where it takes 3.4–3.6 ms. No change here moves the median by more than the runner does, so T-1051 and T-1090 stay open.
- **The one-pixel read stays.** In V8's profile of the 4× frame `getImageData` takes 1.1–2.4 ms a frame: that is the measurement's own one-pixel read after each frame, its fence that the GPU has drawn the frame (without it the frame's drawing is counted in a later frame, or not at all). The canvas backend reads a pixel only in a held view's frames and while it makes the new view ready.
- **The pictures match.** The composed frame against every layer's own blit: 0 pixels differ, both fixtures, every run. Every golden is unchanged.

## How it was measured

`gh workflow run measure.yml -f suite=graphics` on each branch, the five started together: base 48628483981 and change 48628488079, 48628495150; traced and profiled (`-f perf_env="GRAPHICS_PROFILE=1 GRAPHICS_TRACE=1"`) base 48628501460 and change 48628508164. The heap samples (`GRAPHICS_ALLOC=1`, new): base 48625563498 and change 48625569874 (`8e2b5b60`), started together. An earlier set on `b890939f` (before the tinted frames were handed ahead): base 48626409212, 48626389727 (traced); change 48626426252, 48626417145, 48626393931 (traced). Compare a row's columns only with its own still frame: the runners differ.

## Chromium, the reference fortress (1920 × 1080, zoom 3), median of 40–60 frames

| Run | Still | At 4× (frames over 8 ms) | 4× ÷ still | 4× in a snowfall | After a turn | After a level down | After a new season | Played fixture at 4× (longest) | Collections, whole run |
|---|---|---|---|---|---|---|---|---|---|
| base 48628483981 | 3.57 | 7.32 (13) | 2.05 | 7.80 (17) | 1.9–8.1, 1 over 8 | 1.2–5.9 | 2.5–6.6 | 6.18 (22.4) | – |
| change 48628488079 | 2.29 | 5.33 (0) | 2.33 | 5.54 (2) | 1.4–5.9 | 0.9–4.0 | 1.7–4.7 | 3.94 (9.4) | – |
| change 48628495150 | 3.42 | 7.12 (8) | 2.08 | 7.21 (14) | 1.8–8.1, 1 | 1.5–4.8 | 2.6–6.0 | 5.25 (17.7) | – |
| base, traced 48628501460 | 4.85 | 10.77 (36) | 2.22 | 10.46 (38) | 2.6–11.7, 2 | 1.9–7.4 | 3.6–10.5, 3 | 9.04 (28.9) | minor 271 (248 ms), major 16 (623 ms) |
| change, traced 48628508164 | 3.61 | 7.65 (16) | 2.12 | 7.23 (17) | 1.7–8.7, 1 | 1.3–6.1 | 2.4–7.5 | 6.41 (14.3) | minor 264 (239 ms), major 14 (683 ms) |
| base, traced 48626389727 (`b890939f` set) | 3.32 | 6.87 (9) | 2.07 | 6.17 (4) | 1.4–6.9 | 1.0–4.2 | 1.9–9.4, 1 | 4.93 (16.8) | minor 285 (227 ms), major 12 (459 ms) |
| change, traced 48626393931 (`b890939f`) | 3.90 | 7.49 (16) | 1.92 | 8.05 (20) | 1.7–9.6, 1 | 1.3–5.8 | 2.7–9.2, 3 | 6.14 (28.9) | minor 264 (231 ms), major 13 (580 ms) |

All times in ms. A traced run is slower (the tracing costs), so compare it with the traced run of the other branch only.

## Where the objects came from

Sampled over each case's frames (MB, the objects collected counted), base → change: reference still 159 → 104, moved 169 → 119, turn 99 → 69, level 68 → 54, season 126 → 92, session 354 → 266, at 4× 544 → 480, in a snowfall 507 → 451; played still 77 → 50, moved 112 → 85, session 198 → 134, at 4× 108 → 73. By function over every case (the first pair of heap runs, 48623809345 and 48623817410, which sampled the same frames): the composer's drawn-op records and hashes fell from 100 MB to 12 (`drawnOf1`, `hashOf`), `opBounds` (131 → 21), the tinted frames' keys and lookups (`spriteLayer`, `canvas`: 225 MB) left the top fifty, `viewOf`'s names 72 → 28, `inkBounds` 47 → none. Left at the top: `SpatialIndex.collect` (about 190 MB of the 480 at 4×: the simulation's item search, ring by ring, filed as [a follow-up](../../docs/archive/tasks/T-1103-spatial-query-allocations.md)), the moving pass's walk of the cut's tiles (`movingTiles`, `layerSteps`, about 220 MB over the cases) and the creatures layer's own lists.

## What changed

- **The renderer** reuses its moving ops' keyed records from frame to frame (a list handed out is not changed by later frames), works out bounds and ink in buffers, keeps each chunk column's layer names, loops by index where a destructured loop made iterators, and builds the sprite op's options without spreads.
- **The composer** keeps its bookkeeping (the drawn ops' levels, hashes and boxes, the changed boxes, the dirty cells, the cells' rects) in buffers kept from frame to frame, hashes with no closures, and skips the frame's work on its layers when they are the ones it last drew.
- **The canvas backend** looks a tinted frame up by its id before it makes the frame's source, and works out a silhouette's pixels once per op.
- **Tinted frames ahead.** A paced frame counts a tinted frame its new layers ask for first as `ISO_LAYER_TINT_OPS` (20) ops, and hands the ops that ask for them with its list (`warm`); the canvas backend makes those tinted frames in that frame. Before, a layer built over several frames made all its tinted frames in the frame it was first drawn.
- **The measurement** reports the garbage collections of each case (traced) and, with `GRAPHICS_ALLOC=1`, V8's sampled allocations by case and by function.
