# T-1204 — An open side panel can hide the wagon the view starts on

**Closed:** 2026-12-14, in 9d2d01aa.

**Source:** [T-1191](T-1191-wagon-site-near-centre.md) · **Size:** S · **Needs:** none · **Status:** open

## Why

Since T-1191 the wagon stands near the map's centre and a new fortress's view opens centred on it. Opening any side panel (the right-hand tool and info panels) covers the view's right part, so the wagon and the founders round it sit at the panel's edge or under it. A click near the panel's edge also scrolls the view (four e2e specs had to move their sites west of the wagon for this).

## What to do

When a side panel opens over the view's centre, keep what the player was looking at visible: centre the view on the uncovered part of the map (the camera's focus shifts by half the panel's width while the panel is open, and back when it closes), in ASCII and graphics modes. Check it against T-1162 (map widgets beside a tool panel), which handles the same uncovered area.

## Tests

Unit: the focus with and without a panel at each interface size. E2E: a new embark with a panel open shows the wagon's tile in the uncovered part.

## Decisions

- 2026-12-14: the view keeps its centre whenever the sidebar opens or shuts (a panel, `Tab`), not only for the wagon's first view: glyph `camX` moves by `floor(shut / 2) − floor(open / 2)` columns and a shut-and-open over an unmoved camera goes back exactly (this replaces the old memory of a camera the widening clamped); graphics keeps its continuous centre. While the primary button is held the view keeps its top left and moves on the release, so a press that opens Look and drags a selection does not slide the map under the pointer.
- In glyph mode a view against the map's west or east edge stays against it (the edge is what it shows: the `e2e-year` wagon stands at x 0, and a shift of half the panel would hide it). Graphics has no such edge: its camera centres on any tile.
- A click-opened panel's reveal now also takes a tile left of the map view (or within `PANEL_REVEAL_MARGIN` of its left edge) to the middle: keeping the centre moves the view's left quarter off it.
- `centerOn`'s framing with the sidebar shut keeps the tile inside the middle three quarters of the view a panel would leave (it keeps the middle now, not the left).
- T-1162 is untouched: the focus is the map rect's middle, whatever its options do with the boxes (A folds them, B docks them under the panel, C fades them). At 1280 × 800, size 1, a new fortress's wagon stands just above-left of the boxes' corner (out/t1204-shots/after-graphics-1280x800-build.png).

## Progress

- 2026-12-14 (done): the view keeps its centre as the sidebar opens or shuts (glyph `camX` by half the change of the map view's columns, remembered so a shut and open comes back exactly; graphics `IsoMapView` keeps its continuous centre); a click-opened panel also reveals a tile left of the view; `frameOn`'s `keepWidth` is the kept middle's three quarters. Spec 23, 24, graphical-mode.md edited. Unit `test/unit/ui/t1204-panel-keeps-centre.test.ts`, e2e `test/e2e/panel-keeps-wagon.spec.ts`; the T-1191 e2e sites restored round the wagon. Goldens moved on purpose: render/m8-panels (fortress_sidebar), iso/gui-minimap, iso/gui-stockpile. E2E specs whose sites lay in the view's left quarter lay them in the view the panel leaves (first-fire, zones-editor, runecraft-screens, designate-by-drag, panels-act 8c). Follow-ups: T-1206-cursor-off-view-on-panel-key, T-1207-gfx-paused-chop-marks-stale (a painter bug the play-test 5 test met once the view moved; on master too).
