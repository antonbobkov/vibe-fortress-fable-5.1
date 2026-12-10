# T-1082 — The first view of a fortress at the map's edge is a third black void

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** T-1051 (the iso camera's owner) · **Status:** open

## Why

The camera centres on the wagon or hearth (`Home`, and the first view after embarking). When the site's centre is near a map edge, a big black triangle of nothing fills a third of the map view: the first picture a new player gets of their fortress. The glyph view clamps its scroll so the map fills the view.

- Screenshot: `out/gui/shots/1280x800/start-14-fortress-first.png`, `out/gui/shots/1280x800/pf-look-00-home.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load a fixture: main menu `[l]`, `[i]` import, choose `test/fixtures/played-fortress.deepholm`, `Enter`, press `Home`; or start a new game (seed `e2e-1`, the first embarkable region) and look at the first frame.

## What to do

- Clamp the iso camera's centre (at least for `Home` and the first view) so the map's diamond covers as much of the view as it can, as the glyph view clamps its scroll; or frame the outside of the map with the soil face and a dark ground instead of black.
- Free scrolling past the edge may stay.

## Tests

Unit: after `Home` on a site whose wagon is 10 tiles from an edge, at least 80% of the map view's pixels are map, not the clear colour.
