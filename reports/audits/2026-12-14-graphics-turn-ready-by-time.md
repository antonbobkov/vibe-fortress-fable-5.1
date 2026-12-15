# The turn made ready by time, and the budget over two runs — 2026-12-14

**Task:** T-1051 (closed) · **Branch:** t1051-turn (CI 49477698324) · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader), runs 49474947350 and 49474970664; a profile (49468553514, `GRAPHICS_PROFILE=1`) and a trace with allocations (49473394284, `GRAPHICS_TRACE=1 GRAPHICS_ALLOC=1`) on the way.

## What made the turn's two long frames

The [last measurement](2026-12-14-graphics-frame-normalised.md) put the turn's spikes (frames 38 and 40, 14 and 25–29 ms normalised) in `readyNext`. The profile shows where: not in the base's 32 layers (frame 36, 2.8 ms), but in the frame drawn ahead from it, twice.

- The renderer hands the new view's list twice: once to make it ready, and again with its moving pictures as they are then. The backend drew a whole frame ahead for each, and the first was thrown away.
- Each frame drawn ahead drew about 400 moving pictures, most of them creatures whose layers are drawn as one from the runs' pages. The new view's runs were not on the pages yet, so the frame made them in its midst: a run drawn on a page, then the frame drawing from that page, then the next run drawn on it, and so on. Each draw from a page just drawn on waits for it. Over the two frames, about 31 ms went to `drawImage` and 15 ms to making runs.

## What changed

- **The frame ahead is drawn once**, for the last handing. The renderer marks that list (`DrawList.nextShows`); the first handing makes only the tinted frames and the base ready.
- **The runs first.** For the last handing, the backend puts the new view's runs on their pages before the frame ahead, as many a frame as any frame makes (`STACKS_MADE_PER_FRAME`), in frames of their own. The frame ahead then makes none.
- **By time.** The base and the frame ahead are drawn in steps: a layer of the base, or the base's copy, a buried box, a picture or run, or a mark of the frame. A frame takes `ISO_READY_STEPS_PER_FRAME` (32) steps before any is timed, then as many as the frames before took in `ISO_READY_DRAW_MS` (2 ms) on the game's clock, from `ISO_READY_STEPS_MIN` (4) to `ISO_READY_STEPS_MAX` (400). Each frame's drawing is finished there, as the held frames' is. The frame ahead comes out as one drawn whole: the same draws in the same order on the same canvas.

On the reference fortress the frame ahead now takes 6–7 frames of 0.1–1.5 ms each. The runs take one frame of 2–5 ms. The turn shows from frame 48 on a runner like the last measurement's, 7 frames (0.12 s) later than frame 41. On a slow runner (still frame 5.69 ms) it shows from frame 54.

## The budget over two runs

The orchestrator's second rule of 2026-12-14: a frame over 8 ms normalised fails only if it recurs in the same case on both runs. A one-off is noted, not failed. `twoRunVerdict` in `test/perf/graphics-frame.ts` takes a frame as recurring when the other run has one over within `RECUR_FRAMES` (2) frames of it. `test/perf/graphics_budget_verdict.test.ts` judges two runs' JSON so. The rule is in performance-budget.md § Rendering budget.

Each cell is raw → normalised, in ms; a run of frames shows its longest frame. 0 pixels differ in every compared frame on both runs.

| Reference fortress | 49474947350 (still 5.69) | 49474970664 (still 4.19) | Verdict |
|---|---|---|---|
| One item hauled a tile every frame | 4.40 → 3.10 | 2.96 → 2.83 | within |
| At 4× at zoom 1 | 10.50 → 7.38 | 7.92 → 7.56 | within |
| At 4× at zoom 3 | 8.03 → 5.64 | 6.55 → 6.26 | within |
| After a quarter turn | frame 54: 12.11 → 8.52 | frame 55: 7.04 → 6.72 | within (one-off) |
| After a level down | 5.28 → 3.71 | 5.49 → 5.25 | within |
| After a level down from a still view | 5.39 → 3.79 | 3.31 → 3.16 | within |
| After a level up from a still view | 6.18 → 4.34 | 5.07 → 4.84 | within |
| After a new season | 7.92 → 5.57 | 7.55 → 7.21 | within |

The turn's one-off, on the slow runner, is the frame that shows the new view (frame 54): its first moving pass over the new view's creatures, 4.7 ms. The same frame took 5.51 ms normalised on the other run. The frames that make the view ready all stayed under 6.1 ms normalised.

On the played fixture every case is within. It has one one-off: a new season's frame 51 at 8.97 ms normalised, on the slow runner.

The run before the steps' cap was raised (49473354259 and 49473373742, the turn showing from frame 53–54) met the rule too. Its one-offs were a level down's first frame (10.20 ms normalised) and a level down from a still view's frame 8 (10.40), both on the played fixture.

## The new season's long frames

The traced run with allocations (49473394284) had no frame of the new season over 8 ms normalised and no garbage collection in its frames. The new season's case allocated 104 MB over its 65 frames, less than the still frames' 121 MB. The allocations are spread over the moving pass, the effects, the spatial queries and the op drawing, with none above 7 MB. So there is no allocation burst of its own behind the long frames the earlier runs found at frames 23, 29 and 59. They are the page's collections, landing where they fall, and are noted as one-offs; nothing was cut. (The same traced run failed the atlas's cold build budget, at 1.5 s, with the heap sampler on.)
