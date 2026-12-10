# T-1082 — The first view of a fortress at the map's edge is a third black void

**Closed:** 2026-12-10, in 5e57f93c.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** T-1051 (the iso camera's owner) · **Status:** open

## Why

The camera centres on the wagon or hearth (`Home`, and the first view after embarking). When the site's centre is near a map edge, a big black triangle of nothing fills a third of the map view: the first picture a new player gets of their fortress. The glyph view clamps its scroll so the map fills the view.

- Screenshot: `out/gui/shots/1280x800/start-14-fortress-first.png`, `out/gui/shots/1280x800/pf-look-00-home.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load a fixture: main menu `[l]`, `[i]` import, choose `test/fixtures/played-fortress.deepholm`, `Enter`, press `Home`; or start a new game (seed `e2e-1`, the first embarkable region) and look at the first frame.

## What to do

- Clamp the iso camera's centre (at least for `Home` and the first view) so the map's diamond covers as much of the view as it can, as the glyph view clamps its scroll; or frame the outside of the map with the soil face and a dark ground instead of black.
- Free scrolling past the edge may stay.

## Tests

Unit: after `Home` on a site whose wagon is 10 tiles from an edge, at least 80% of the map view's pixels are map, not the clear colour.

## Decisions (2026-12-10)

- **Frame, not paint.** `centerOn` in graphics mode frames the map (`IsoCamera.frameOn`, called by `IsoMapView.centreOn`): from the tile the centre moves toward the map's middle as far as the map's diamond on the view's floor plane needs to cover the whole map view, but no farther than keeps the tile inside the middle half of the view's pixels, Look's follow box (so a followed tile does not move the view at once). A tile far from the edges is centred exactly; a map smaller than the view is centred in it. The outside of the map stays the clear colour.
- **Every `centerOn`**, not only `Home` and the first view: a jump to a log line, an alert or a panel's row is the same call, and a black third is as bad there. A press or drag on the minimap stays exact (`centerOn(…, exact)`), so the view follows the pointer (T-1018's drag); the arrows, a drag of the map, the edge scroll, the zoom and a load (the saved camera) are not framed: free scrolling to the edge stays.
- **The sidebar.** With the sidebar shut the framed tile also stays left of three quarters of the view a panel would leave, since an opening panel keeps the picture against the top left: otherwise a wagon at an east-side edge, framed to the right of the centre, went under the sidebar the moment the player opened Build. The centre is the one, among those that keep the tile so, nearest to filling the view, then nearest the tile (a small 2D search, `bestMove` in `camera.ts`), so the view still slides along the edge where it cannot move right.
- **The saved camera is written back unclamped** in graphics mode (`IsoCamera.toGlyph(cols, rows, false)`): a framed centre can lie nearer an edge than half the glyph view, which a clamped glyph camera could not hold, so a save and load in graphics mode moved the view. Glyph mode clamps the camera when it draws (and at the switch), so it is unchanged.
- **Glyph mode** is untouched (its `centerOn` already clamps).
- `IsoCamera.centreOn` stays exact: the screenshot tool's map pictures, the clips and the picture goldens call it.
- At 1280 × 800 with the sidebar shut a tile 10 tiles from an edge now shows 96% map (75% centred exactly); the played fixture's `Home`, whose wagon is nearer its edge, about 90% (was about 60%), and the wagon stays in view when Build opens. A tile in a corner keeps the corner's black where the middle half allows no more.
- Spec: 23 § Graphical mode › Camera, `graphical-mode.md` § The camera.
- A load is not framed: the save opens at its own centre, also when the load closes Look (e2e `graphics-quick-save-load` caught a framed restore). Screenshots: `out/t1082-first-view-shots/` (before/, after/).
