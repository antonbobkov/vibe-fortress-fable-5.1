# T-1004 — Drop the empty occluders list from the graphical map's draw list

**Closed:** 2026-12-08, in 147c957e.

**Source:** [T-998's work file](T-998-iso-occluders-in-order.md) · **Size:** S · **Needs:** T-998 · **Status:** open

## Why

Since T-998 the renderer keys each occluder into the level's moving ops in painter's order, and `DrawLevel.occluders` is always empty. The field, its doc comment in `draw-list.ts` ("then the occluders re-drawn over the moving ones") and the loops over it in `backend-canvas.ts` and `backend-raster.ts` describe a pass that no longer exists. T-998 left them so as to change only `renderer.ts`.

## What to do

- Remove `occluders` from `DrawLevel` (`src/render/iso/draw-list.ts`) and its loops from both backends; correct the module comments of `draw-list.ts`, `backend-canvas.ts` and `order.ts` (which says the renderer "redraws the occluders … after them").
- Remove `occluders: []` from the tests that build a `DrawLevel` by hand (`t935-renderer.test.ts`, `t939-buildings.test.ts`) and the `level.occluders` assertions of `t935-renderer.test.ts` and `t935-occluders.test.ts`.

## Files

Owns: `src/render/iso/draw-list.ts`, `backend-canvas.ts`, `backend-raster.ts`, `order.ts` (comment), `renderer.ts` (the `occluders: []`), the tests named.

## Tests

None new; the existing iso tests pass unchanged in meaning.

## Gates

lint, typecheck, docs:check; `npx vitest run test/unit/render/iso test/golden/iso`; every golden byte-identical.

## Decisions (made in the work)

- **Done as written.** `DrawLevel.occluders` and the two backends' loops over it are gone; the module comments of `draw-list.ts`, `backend-canvas.ts` and `order.ts` say the static pictures are drawn again among the moving ops. The tests that built a `DrawLevel` by hand (`t935-renderer`, `t939-buildings`) drop `occluders: []`, and the `level.occluders` assertions of `t935-renderer` and `t935-occluders` are gone (they asserted the empty list the field always held). Every golden was byte-identical after this step alone.
