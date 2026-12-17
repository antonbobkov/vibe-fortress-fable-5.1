# T-1293 — The arrival wagon's wheels are upright ellipses: mock-ups for a new wagon

**Closed:** 2026-12-17, in aedc1818e.

**Source:** the owner, 2026-12-16 ("Make some mocks of arrival wagon - current version looks odd (wheels are ellipses)") · **Size:** S · **Needs:** — · **Status:** done on branch t-owner-1216; to close at merge

## Why

The wagon's wheels (`src/render/sprites/art/workshops.ts`, `wagon()`, the `wheel` helper) are drawn as upright ellipses in screen space, not as circles in the wagon's side, so at every zoom they read as discs turned toward the viewer.

## Mock-ups

Page: `reports/designs/2026-12-16-arrival-wagon.html` (pictures beside it). Mock-up code on branch `owner-wagon-mockups` (`test/mockups/owner-wagon/`, not for master): play-test 12's save at noon, the game's iso renderer and atlas with the wagon's art patched as Vite loads it, zooms 1 to 4 and two camera turns.

- **Now**: upright ellipse wheels; the whole wagon, hood too, tinted by the wood.
- **A**: Now's wagon, each wheel a solid plank wheel drawn in the wagon's side (a circle through the view's projection). Smallest change.
- **B**: Now's body and hood, the hood in its own linen (an accent layer for workshop art), bigger spoked wheels, small at the front.
- **C**: a covered wagon: a bowed linen hood over hoops, open at the front, side boards, a seat, spoked wheels.
- **D**: an open two-wheeled cart with shafts and a load under a tarp.

Suggested: C; B if the shape should stay close to now.

## Decision

2026-12-17, the owner: option D.

Done on t-owner-1216: `wagon()` in `src/render/sprites/art/workshops.ts` is option D, an open two-wheeled cart (a board bed, two 10-spoke wheels drawn as discs in the cart's side by `discWheel`, shafts and a prop, a load under a tied green tarp). Workshop art gained cloth (`cloth()`, the `CLOTH` flag): a colour kept in the frame's accent layer, so the material tints the wood and not the tarp. Spec: 23 § Buildings. Test: `test/unit/render/sprites/art/owner-wagon-cart.test.ts` (fails on the old wagon: no tarp in the accent layer, no disc wheel).
