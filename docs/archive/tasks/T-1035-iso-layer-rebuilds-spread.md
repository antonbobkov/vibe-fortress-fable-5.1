# T-1035 — Spread the graphical map's static layer rebuilds over frames

**Closed:** 2026-12-08, in 569ef373.

**Source:** [T-944's work file](T-944-iso-overlays.md) (its timings) · **Size:** M · **Needs:** T-944 · **Status:** open

## Why

A static layer's key carries the overlays it shows (23 § Graphical mode › Performance), so switching an overlay on or off, or a turn, a level change or a lighting step, makes every layer in view new at once. `IsoRenderer.build` then builds every one of them in that frame: on the reference fortress at 1920 × 1080 and zoom 3 the first frame takes about 55 to 70 ms against about 11 ms once cached (T-944's timings). The canvas backend already draws at most `ISO_LAYER_REDRAWS_PER_FRAME` layers into canvases a frame and the rest straight onto the context, but the ops of every new layer are still built in the one frame.

## What to do

- In `IsoRenderer.build`, build at most a budget of new static layers a frame (by count or by time), nearest the view's centre first, and draw the rest from the last layer kept for the same chunk and level under any key (a picture one toggle old) until their turn; a layer with no older picture is built at once, so the picture is always whole.
- Measure the first frames after an overlay toggle and after a turn on the reference fortress, before and after, with T-1005's method.

## Files

Owns: `src/render/iso/renderer.ts`, `src/render/iso/layer-cache.ts`, 23 › Performance.

## Gates

lint, typecheck, docs:check; the iso unit tests and goldens unchanged (a golden draws one frame from a new renderer, so every layer is built); every file under `test/golden/render/` byte-identical and the world hashes unchanged. Presentation only, so no sweep.
