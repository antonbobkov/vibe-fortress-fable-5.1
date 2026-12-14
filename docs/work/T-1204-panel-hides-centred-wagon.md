# T-1204 — An open side panel can hide the wagon the view starts on

**Source:** [T-1191](../archive/tasks/T-1191-wagon-site-near-centre.md) · **Size:** S · **Needs:** none · **Status:** open

## Why

Since T-1191 the wagon stands near the map's centre and a new fortress's view opens centred on it. Opening any side panel (the right-hand tool and info panels) covers the view's right part, so the wagon and the founders round it sit at the panel's edge or under it. A click near the panel's edge also scrolls the view (four e2e specs had to move their sites west of the wagon for this).

## What to do

When a side panel opens over the view's centre, keep what the player was looking at visible: centre the view on the uncovered part of the map (the camera's focus shifts by half the panel's width while the panel is open, and back when it closes), in ASCII and graphics modes. Check it against T-1162 (map widgets beside a tool panel), which handles the same uncovered area.

## Tests

Unit: the focus with and without a panel at each interface size. E2E: a new embark with a panel open shows the wagon's tile in the uncovered part.

## Progress

- 2026-12-14: the view keeps its centre as the sidebar opens or shuts (glyph `camX` by half the change of the map view's columns, remembered so a shut and open comes back exactly; graphics `IsoMapView` keeps its continuous centre); a click-opened panel also reveals a tile left of the view; `frameOn`'s `keepWidth` is the kept middle's three quarters. Spec 23, 24, graphical-mode.md edited. Unit `test/unit/ui/t1204-panel-keeps-centre.test.ts`, e2e `test/e2e/panel-keeps-wagon.spec.ts`; the T-1191 e2e sites restored round the wagon. Next: local gates, CI.
