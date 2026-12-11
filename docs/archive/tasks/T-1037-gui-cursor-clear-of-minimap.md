# T-1037 — Graphics: the map cursor and its marks stay clear of the minimap and the level gauge

**Closed:** 2026-12-08, in d330155a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 1 · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

In graphics mode the minimap and the level gauge stand over the map view's bottom right corner (24 § Graphical interface › The minimap and the level gauge): about 20 × 14 cells, a seventh of the map view while the sidebar is open. The keyboard cursor's scroll margin (`IsoMapView.marginPan`, called with `CURSOR_SCROLL_MARGIN` from `ui/screens/fortress.ts`) keeps the cursor three steps inside the whole map rect, so the arrows walk the cursor under the two boxes without the view moving. In the audit, `d d Enter`, `Shift+→`, `↓ ↓ ↓`, `Enter` designated 44 tiles that were drawn entirely under the minimap; only the tip of the cursor's diamond showed between the gauge and the minimap (screenshots `02` and `03`); a stockpile drawn with the arrows went under the gauge the same way (`10`). In glyph mode the same keys leave the box in plain view. A mouse player is not hit (the boxes take the clicks over them), but a keyboard player places and reads boxes, ghosts and zones by eye.

## What to do

- The graphics `MapView` treats the minimap's and the gauge's boxes as outside the view for the cursor: `marginPan` keeps the cursor's diamond at least the margin away from the map rect's edges and from the union of the two boxes (their pixel rects from `ui/graphical/minimap.ts`'s layout, handed to the view by the app each frame, empty when the Minimap setting is off or the boxes are not drawn). When the cursor would sit under the boxes, the view pans up or left (whichever needs fewer steps) until it is clear.
- Look's follow (`IsoMapView.follow`) keeps its middle half; check that the middle half never reaches the boxes at the smallest map view that still draws them, and say so in the doc comment.
- 24 § Graphical interface › The minimap and the level gauge: one sentence, the keyboard cursor is never left under the minimap or the gauge; the view moves first.

## Files

`src/render/iso/map-view-iso.ts`, `src/render/map-view.ts` (the occluded rect on the view, if it goes there), `src/app/game.ts` (handing the boxes' rects over), `src/ui/graphical/minimap.ts` (reading the layout); tests under `test/unit/render/iso/` or `test/unit/ui/graphical/`.

## Spec

`02-systems/24-ui-and-input.md` § Graphical interface › The minimap and the level gauge.

## Tests

Unit: a cursor stepped toward the bottom right corner of a graphics view with the minimap shown makes `marginPan` pan before the cursor's diamond meets the boxes' rect; with the Minimap setting off, the old margin holds. E2E (`graphics-designate`): a box designated with the arrows toward the bottom right corner is wholly outside the minimap's rect (`isoView()`'s screen point of each corner).

## Gates

lint, typecheck, docs:check, the unit tests and the graphics e2e specs. Glyph goldens and world hashes unchanged; no sweep.

Run at the close: lint, typecheck, docs:check, strings:check, interface:check; vitest render, ui/graphical, golden, t967, t514 (613 passed); CI run 48239734482 green, e2e: 55 passed.

At the close: the middle half of Look's follow does reach the boxes (at 1280 x 800 with the sidebar open the minimap's top left lies inside it), so follow moves a tile out from under them as marginPan does (24 § The minimap and the level gauge).
