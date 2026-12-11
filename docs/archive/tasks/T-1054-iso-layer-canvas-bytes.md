# T-1054 — The canvas backend's kept layers held to the presentation's memory budget

**Closed:** 2026-12-10, in 5e8421b8.

**Source:** [the atlas and memory measurement](../../../reports/audits/2026-12-09-graphics-atlas-and-memory.md) (T-1052) · **Size:** S · **Needs:** T-1051 (it owns `src/render/iso/backend-canvas.ts`) · **Status:** open

## Why

performance-budget.md § Rendering budget gives the presentation 100 MB in graphics mode. The canvas backend keeps each static layer it drew as an offscreen canvas, at most `CANVASES_KEPT` (512) of them, counted by number and not by size. On the reference fortress at 1920 × 1080 and zoom 3, one backend that drew the still view, the four turns, a level down and a new season kept 175 layer canvases of 79 MB; with the atlas's 32.6 MB and the composer's 2.3 MB that is 114 MB, over the budget, and the count cap allows more than twice as many layers. One view's still frames keep 73 layers, 33 MB.

## What to do

- Cap the kept layer canvases by their bytes (width × height × 4), least recently used out, at a constant of `render/constants.ts` (an *unmeasured* number chosen so the atlas, the kept layers and the composer's canvases stay within 100 MB, about 60 MB), beside or in place of `CANVASES_KEPT`.
- A layer evicted is drawn again when it is next in view, as one past the cap is today; check that the frames after a turn on the reference fortress do not get slower (the `graphics` suite's `after a turn` figures).
- Record the cap and the measured peak in performance-budget.md § Rendering budget.

## Tests

A unit test that the kept canvases' bytes never pass the cap over a run of turns; `test/perf/graphics-frame.spec.ts`'s memory lines (`measure.yml -f suite=graphics`) show the session backend within it; the iso goldens unchanged.
