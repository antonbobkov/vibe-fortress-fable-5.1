# The graphics frame on the normalised figure — 2026-12-14

**Tasks:** T-1115 (closed), T-1051 (still open) · **Branch:** t-frame-ratio (CI 49465393054) · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader), runs 49463525565 and 49463530653, and 49464410037 with `GRAPHICS_TRACE=1`. No renderer change: only the measurement's report and the budget's rule.

## The rule

The orchestrator decided on 2026-12-14 that the graphics frame budgets are judged on a runner-normalised figure, not on raw ms. GitHub's runners differ in speed by about 25 %, and a frame is about twice the still frame of its own run. The rule:

- normalised frame = frame ms × (4.0 / the same run's still-frame ms);
- the still frame is the median still frame of the reference fortress at zoom 3, in the same run;
- the budget stays 8 ms on that figure, and must be met on two runs;
- a steady case is judged by its median, and a run of frames after a change (a turn, a level change, a new season) by every frame.

The rule is in performance-budget.md § Rendering budget and in 23 § Graphical mode › Performance. `graphics-frame.spec.ts` now prints every case raw and normalised, and ends each fixture with the budget's cases against 8 ms normalised. The JSON carries them as `budget`. The helpers are `normalisedMs` and `budgetRows` in `graphics-frame.ts`, with a unit test, `test/unit/render/iso/frame-budget-normalised.test.ts`.

## Results, reference fortress

Each cell is raw → normalised, in ms. **Bold** is over 8 ms normalised. A run of frames shows its longest frame.

| Case | 49463525565 (still 4.36) | 49463530653 (still 4.36) | 49464410037, traced (still 4.32) | Verdict |
|---|---|---|---|---|
| Zoom 1 at 4× (T-1115) | 8.39 → 7.68 | 8.52 → 7.82 | 8.21 → 7.59 | within |
| Zoom 3 at 4× | 6.57 → 6.02 | 6.44 → 5.92 | 6.16 → 5.70 | within |
| Zoom 4 at 4× | 4.32 → 3.96 | 4.88 → 4.48 | 4.95 → 4.58 | within |
| At 4× in a snowfall | 5.37 → 4.92 | 5.12 → 4.70 | 4.85 → 4.49 | within |
| One item hauled a tile every frame | 3.24 → 2.97 | 3.28 → 3.01 | 3.70 → 3.43 | within |
| After a quarter turn | frame 40: 27.52 → **25.22** | frame 40: 31.12 → **28.58** | frame 40: 31.76 → **29.37** | over |
| After a level down | 4.70 → 4.31 | 4.45 → 4.09 | 5.49 → 5.08 | within |
| After a level down from a still view | 3.86 → 3.54 | 3.40 → 3.12 | 3.51 → 3.25 | within |
| After a level up from a still view | 5.82 → 5.34 | 4.95 → 4.54 | 5.35 → 4.95 | within |
| After a new season | 5.17 → 4.74 | frame 59: 13.50 → **12.40** | frame 29: 19.34 → **17.88** | over on one run of two |

Every compared frame matched the reference backend: 0 pixels differ.

On the played fixture every steady case is under 4.4 ms normalised. Its turn had two or three frames over 8 ms (17.7 and 85.6 ms normalised, not at the same frames from run to run). One run had a level up from a still view at 19.4 ms normalised.

## T-1115: closed

The zoom-1 case is 7.68 and 7.82 ms normalised on the two runs, and 7.59 on the traced one. The earlier passes' final runs read the same way: pass 8's 9.36 and 8.50 ms are 7.62 and 7.69 normalised, and pass 9's 8.02 and 10.39 ms are 7.84 and 7.96. The margin is thin, 0.2–0.4 ms.

## T-1051: still open

**After a quarter turn.** The first frame after the turn is not the spike. It takes 3.3–3.9 ms (3.0–3.6 normalised), and the held frames after it stay under 6 ms normalised. Two frames are over on every run: frame 38 at 13.8–14.7 ms normalised, and frame 40 at 25.2–29.4 ms, 3.2–3.7 times the budget. The new view shows at frame 41.

Those two frames make the held-back view's base ready (`readyNext`, at most `ISO_READY_LAYERS_PER_FRAME` = 32 layers a frame; 404 and 368 ops). The trace finds no garbage collection in them, and they come at the same frames with the same ops on every run. They are frame work, not noise.

**After a new season.** It is within on run 1. Run 2 has one frame over: frame 59, at 12.40 ms normalised. The traced run has two: frames 23 and 29, at 12.88 and 17.88 ms normalised. The trace puts 8.7 and 15.3 ms of those two in garbage collection.

**Proposed** in the work file; the code is not changed:

1. Weigh the base's readying by time, as the held frames already are. The turn would then show about 0.1 s later, with no frame over 8 ms normalised.
2. Or give a turn its own budget, for example no frame over 33 ms normalised and at most two over 8 ms per turn.

The first is preferred. For the season, how to treat frames that a garbage collection lands in is left for a decision.
