# Measurement: the levels next to a still view built ahead

**Task:** T-NEW level-first-visit · **Date:** 2026-12-12 · **Commits measured:** base `17be2f2d` (master `bfd047bd` with the bench's new cases; branch `t-level-lag-mouse-base`), change `7bba7c48` (t-level-lag-mouse) · **Kind:** the frames after a level change of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built in Node and built and drawn in Chromium on GitHub's runners · **Source:** [the work file](../../docs/work/T-NEW-level-first-visit.md), [the T-1051 measurement](2026-12-10-graphics-view-change-ahead.md)

## The answer

- **A level shown the first time no longer lags.** After the view has been still for 3 s, a level down on the reference fortress in Chromium shows the new view from frame 6, not 25 (0.10 s, not 0.42 s at 60 Hz), and a level up from frame 9, not 36–37 (0.15 s, not 0.6 s). On the played fixture: frame 7, not 17, and frame 8, not 19. In Node, with no canvases to draw, both show from frame 3, against 21 and 31–32.
- **Why it lagged.** Every layer is keyed by the view's level, so a level change built and drew all nine levels the view shows again. Between views a level apart only the view's level and the one under it draw different pictures (a probe of both fixtures at zoom 2); every level further down is the same, and above the hilltop all are.
- **What it costs.** A settled frame now builds the views a level up and down for at most 1 ms, and the canvas backend draws them for at most 1 ms, until both are built and drawn. The still case, measured in the frames that do this, takes 1–2.5 ms more (reference fortress in Chromium 5.6–6.2 ms against 3.4–3.8 ms; in Node 3.9–4.3 ms against 2.7 ms); the change's runners were also slower (its atlas took 1.34 s against 1.05–1.13 s). No held frame over 8 ms in either branch beyond the one or two each run had before.
- **Memory stays in its cap.** One backend through every case holds 67.6 MB on the reference fortress against 67.8 MB: the layers kept reach the same 60 MB cap. A layer built ahead is drawn only while the kept canvases are under three quarters of it.
- **The pictures match.** Composed against every layer's own blit: 0 pixels differ, on both fixtures, in every run. The unit test compares the new view with a whole build. Every iso and render golden is unchanged.
- **Turns are unchanged**: still built when they happen (frame 41–46 against 41–46 on the reference fortress).

## How it was measured

`gh workflow run measure.yml -f suite=graphics` on each branch, started together, twice: base 48994991898 and 48995770334, change 48995011114 and 48995783959. The bench's new cases (`test/perf/graphics-frame.ts`, `graphics-frame-page.ts`) hold the view still for 180 frames (3 s at 60 Hz) before the level change; the earlier cases (5 frames still) are kept.

## Chromium, reference fortress (1920 × 1080, zoom 3)

| Case | Base (two runs) | Change (two runs) |
|---|---|---|
| still | 3.42 ms; 3.76 ms | 5.57 ms; 6.24 ms |
| level down after 5 still frames | frame 25; 26 | frame 22; 22 |
| level down after 3 s still | frame 25; 25 | frame 6; 6 |
| level up after 3 s still | frame 37; 36 | frame 9; 9 |
| after a turn | frame 41; 46 | frame 45; 43 |
| one backend through every case | 67.77 MB | 67.60 MB |

## Chromium, played fixture

| Case | Base (two runs) | Change (two runs) |
|---|---|---|
| still | 2.35 ms; 2.54 ms | 2.78 ms; 2.77 ms |
| level down after 3 s still | frame 17; 17 | frame 7; 7 |
| level up after 3 s still | frame 19; 19 | frame 8; 8 |

## Node (built only), reference fortress and played fixture

| Case | Base (two runs) | Change (two runs) |
|---|---|---|
| reference: level down / up after 3 s still | frame 21 / 31; 21 / 32 | frame 3 / 3; 3 / 3 |
| played: level down / up after 3 s still | frame 14 / 15; 14 / 17 | frame 3 / 3; 3 / 3 |

## What changed

- **Built ahead.** A frame whose view is settled, as it was the frame before, builds the layers of the views a level up and down (the way the level last changed first) that have no layer of their place, nearest the centre first, for `ISO_AHEAD_BUILD_MS` (1, *unmeasured*), and lists them as the draw list's `ahead`.
- **Shared.** A layer built whose pictures are those of the layer last built for its chunk, level and turn takes that layer's lists and key, so the backend draws nothing for it and keeps one canvas.
- **Drawn ahead.** The canvas backend draws the layers listed ahead in settled frames for `ISO_AHEAD_DRAW_MS` (1, *unmeasured*), while its kept canvases are under `ISO_AHEAD_CANVAS_SHARE` (0.75, *unmeasured*) of `ISO_LAYER_CANVAS_BYTES`. A level change then finds them built and drawn and only makes the new view ready (its tinted frames and base).
