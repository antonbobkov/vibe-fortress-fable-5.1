# T-944 — Designations, zones and every overlay on the graphical map

**Closed:** 2026-12-08, in 6cda1e78.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-935 · **Status:** open

Phase 3. Owns `layers/overlays.ts`; parallel with the other layer tasks.

## Why

Every overlay of 23 step 8 must show in graphics mode, on the ground and never over a creature ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Overlays).

## What to do

- `layers/overlays.ts`: from the scene's overlays, on the topmost drawn surface of each column: designation tints with the queued, assigned and blocked blink; zone tints with the selected zone at twice the alpha and a dashed border on the zone's edge; priority digits, fluid levels and stockpile usage as small marks; temperature; light; jobs, paths, connectivity and chunks; squad stations and patrols; heard tunnels as dotted lines; the undiscovered designation outline.
- The small numeral and mark art in `render/sprites/art/marks.ts`.

## Files

Owns: `src/render/iso/layers/overlays.ts`, `src/render/sprites/art/marks.ts`.

## Spec

Written: 23 › Overlays.

## Tests

Unit: each overlay of the overlay menu draws on a hand-made map and only when switched on; a designation under a dwarf is drawn under the dwarf; a still frame (`animFrame` 0) shows every designation steady. Golden `iso-overlays` (designations, zones and stockpile usage on the reference fortress).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Where an overlay lies.** The overlays of a view-level tile are drawn on its column's topmost drawn surface: a block's top a level up (the cut, or an undiscovered block), a floor, the liquid in the tile at the liquid's height, or, through open tiles, the first surface below (the lowest level drawn when the column is open all the way). Only the view level's overlays are drawn, as the glyph map composes only the view's level.
- **Static where it is exact.** The overlays are drawn into the chunk's cached layer, in the tile's place between the fluid and the items, so a creature, an item and a building on the tile cover them. A block's overlay is an occluder with its block (the renderer draws the block again over a creature behind it, and its tint with it, or the tint would have a hole). Two parts are drawn every frame with the moving pictures instead: the overlays on a liquid (the fluid layer draws its moving light and veils over a cached tint), and the routes of `jobs` and `paths`, which shrink every step.
- **The cache key.** What an overlay shows without an event (the toggles, the selected zone, a designation's work state and its blink, the squads' stations, the job targets, heard tunnels, stockpile bands, the surface temperature and connectivity revision while those are on) is part of each static layer's key: `overlayKey(frame, cx, cy, k)`, which the renderer adds to `layerKey` (its one line). A blink's two phases are two keys, so both pictures stay cached and a blink costs no rebuild; only a layer that drew a queued or assigned designation carries the phase. The designations a layer drew are remembered by map, chunk and view level when it is built, and their work state asked every frame (a job taken or released has no event). The selected zone keys only the chunks it covers. A designation placed or removed, a zone, a fluid level and a building's light already dirty their chunk by event.
- **The stockpile usage** asks 13's `freeSlots` (about 0.3 ms for the reference fortress's ten stockpiles), so its bands are worked out again only when the tick, 13's render generation or the stockpiles' ids and sizes move.
- **Looks** (23 › Overlays): each tint is its palette colour lifted so its brightest channel is at least 192 (`TINT_LIFT`, hue kept): the zone and designation rows are dark backgrounds for glyphs (`zone_stockpile` #23303F), and at `ZONE_TINT_ALPHA` unlifted they only darkened the ground (the first screenshots showed no zone at all). Zones at `ZONE_TINT_ALPHA`, the selected zone at twice it with a solid border, the others a dashed border (2 px on, 2 off) on their edge. A designation fills at 0.45 (`DESIGNATION_ALPHA`, as the glyph map paints its whole cell) with an outline in its tint inside the diamond, blinking as 23 § Animation; an undiscovered one is a dashed outline, steady. Numerals are `mark:digit/0 … 9` (3 × 5 px, white, outlined, tinted at draw); the usage band is 14 × 2 px below the diamond's middle; a heard tunnel is a 6 × 4 `hostile` dot per tile, half strength still to dig. Temperature, light, jobs, paths, connectivity, chunks and squad stations tint at `ZONE_TINT_ALPHA` with their glyph colours. The constants are named in `overlays.ts`, as `marks.ts` names its own.
- **Accepted limits.** The temperature key follows the surface temperature only: a fire's or the hearth's heat redraws when its chunk is next dirtied. Stockpile usage follows reservations at tick granularity. The reference fortress's floors are covered in barrels, so its zones mostly show by their borders and the usage bands.
- **Expectations changed:** none. **Goldens moved** (their fixtures have zones, which the default overlays draw; with the layer's drawing switched off every one of them matched its old hash): `iso/buildings`, `iso/creatures-raid`, `iso/effects-volley`, `iso/fluids-brook`, `iso-surface`, `iso/items-stockpile`, `iso/marks-tools`, `iso/plants-woods`. The `gui-*` goldens and `iso-halls` did not move.
- **The golden** is `iso/overlays` (T-935's loop claims `iso-*`, as T-937 found): the reference fortress's surface with the zones, the first stockpile selected and the usage bands; a dig round the farm hall a level down with the priority digits, turned; dig into undiscovered rock two levels down by the river bed.

## Timings

T-1005's method: the frame's draw list built 60 times by one renderer, the median of the last 40, Node, this machine (shared with other agents, so each comparison is made within one process, three rounds alternating the configurations), 1920 × 1080, zoom 3. The reference fortress as it is (its zones; no designations), and 646 walls designated dig round its farm hall a level down.

| View | Overlays off | Default (designations, zones) | Other |
|---|---|---|---|
| Surface (48, 77, 27), still | 12.0–14.8 ms | 12.2–15.1 ms | zones, usage, a zone selected: 11.4–13.8 ms |
| Farm hall (55, 62, 26), 646 designations, still | 0.96–1.06 ms | 1.30–1.39 ms | priority digits: 1.31–1.57 ms |
| Farm hall, the blink's phase changing every frame | — | 1.51–1.86 ms | |

Once the layers are cached the overlays cost about 0.3 ms with many designations (their work state asked every frame) and nothing measurable on the surface, within this machine's noise; a blink costs about 0.2–0.5 ms more, since both of its pictures stay cached. The layer's key alone costs 0.03 ms a frame for 576 layers, 0.08 ms with the stockpile usage on. The first frame after an overlay is switched builds every layer in view (55–80 ms on the surface, as after a turn): [T-1035](../../work/T-1035-iso-layer-rebuilds-spread.md). The surface frame is over the 8 ms budget with the overlays off too (T-1005's follow-ups); this task adds nothing to it.
