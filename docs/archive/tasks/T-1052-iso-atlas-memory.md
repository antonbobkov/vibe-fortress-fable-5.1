# T-1052 — Measure the sprite atlas's memory in graphics mode

**Closed:** 2026-12-09, in eda000a5.

**Source:** [the frame budget's measurement](../../../reports/audits/2026-12-08-graphics-frame-budget.md) (T-968) · **Size:** S · **Needs:** T-968 · **Status:** open

## Why

performance-budget.md § Rendering budget says the sprite atlas holds at most 64 MB of pages and tinted frames, and that the presentation stays within 100 MB in graphics mode. Both are *unmeasured*. T-968 measured the atlas's build time (1.08 s in Chromium, within its 1.5 s) but not its memory. The canvas backend now also keeps a base canvas and a frame canvas of the view, beside its layer canvases (`CANVASES_KEPT`) and the tint cache.

## What to do

- In `test/perf/graphics-frame-page.ts`, after the cases, count the bytes held:
  - the atlas's page canvases (width × height × 4);
  - the tint cache's canvases;
  - the backend's kept layer canvases and its base and frame canvases.
  Report the counts beside the frame times, and take `performance.memory` where Chromium gives it.
- Replace the *unmeasured* marks with the figures, in a dated report under `reports/audits/`, or cap what the measurement finds over the budget.

## Files

`test/perf/graphics-frame-page.ts`, `test/perf/graphics-frame.spec.ts`; performance-budget.md § Rendering budget; `src/render/iso/backend-canvas.ts` and `src/render/sprites/tint.ts` only if a cap is needed.

## Gates

lint, typecheck, docs:check; the `graphics` suite on GitHub.
