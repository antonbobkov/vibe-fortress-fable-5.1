# T-1304 — A fire's lift of the night outdoors still falls in tile steps

**Closed:** 2026-12-17, in 2ecca1efe.

**Source:** T-1283 (the fire light's warmth is now laid over a floor smoothly) · **Size:** S · **Needs:** mock-ups · **Status:** open

## Why

T-1283 lays a floor's fire light over it blended from its corners, so the warm pool falls off smoothly with no tile steps. Outdoors at night (or under a gloomy sky) the light also lifts the dark (`ISO_FIRE_LIGHT_NIGHT_LIFT`), and that lift is still each tile's lighting step: the floor's brightness round a camp fire or a burning tree at night steps from tile to tile, under the smooth warm wash. Underground nothing is darkened, so this shows only on the surface at night: the picture golden `iso/creatures-needs` (a hearth on open ground at night) shows faint diamond steps round the smooth warm wash.

## What to do

Mock-ups of a burning tile and a lantern on the surface at night, now and with the lift blended across the floor too (for example the floor drawn at the night's steps and a lighter wash laid over it by the same corners), then a pick. Keep the cached layers: a still frame costs nothing.

## Spec

23 § Graphical mode › The cut (the fire light outdoors at night).

## Tests

The light's corners at night (T-1283's test of shared corners, for the lift); the surface goldens at night if any.

## Mock-ups

The Meadow playground at 22:00 with a lantern and a burning shrub, zoom 2 and 3, on `t-look-3-mockups` (not for master); the page is [`reports/designs/2026-12-16-look-fixes-3.html`](../../../reports/designs/2026-12-16-look-fixes-3.html).

- **A**: the floor drawn at its brightest corner's steps, and a black veil over it shaded from the corners, each corner's share `1 − DIM_FACTOR^(s − lo)`. A multiply: the floor keeps its colours and grain, and the dark falls off smoothly.
- **B**: the floor at the night's full dark, and a wash of its own colour at the brightest corner's lift laid over it by the corners. Smooth too, but the wash flattens the grass near the fire.

## Decision

**A**, the same corner blend as T-1283. At each corner the floor is as dark as that corner's light leaves it, whichever floor it is drawn on. It adds one cached diamond per lit outdoor floor at night, built with the layer, so a still frame costs nothing. No flicker (T-1183).

## Progress

- 2026-12-16: picked A; implemented (`fire-light.ts` `nightVeil`, `LayerTile.floorNight`, `terrain.ts` `floor`); spec 23 § Fire light; test `test/unit/render/iso/t1304-night-lift.test.ts`; T-1183's `floorLook` helper now lays every shaded diamond in order.
- 2026-12-17: frame times, Measure (graphics) on GitHub, master 5c62b1533 (run 50003526447) against this branch (run 50003565246), median ms: Node still 5.22 / 5.53, Node 4× 7.97 / 7.14, Node 4× zoom 1 9.73 / 9.29; Chromium still 3.67 / 3.35, 4× 5.32 / 4.89, 4× zoom 1 3.66 / 4.06, longest after a turn 5.57 / 5.98. All within 16.7 ms and within the runs' noise. Both runs failed only the release build's cold atlas build (1,609 / 1,581 ms against 1,500), as master does (docs/work/T-1309-atlas-cold-build-over-budget.md).
