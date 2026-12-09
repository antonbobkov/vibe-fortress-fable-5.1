# T-1019 — Graphics: the world map's pictures under the colorblind palette

**Closed:** 2026-12-08, in fb489cea.

**Source:** [T-965's work file](T-965-gui-world-map-embark.md) · **Size:** S · **Needs:** T-965 · **Status:** open

## Why

The world map's region pictures (`render/sprites/art/world.ts`) are drawn in their own colours, so the colorblind palette (24 § Accessibility and comfort) does not recolour them, as it recolours the glyph map's biome colours (`grass_green` has a colorblind colour). The biome is named in the region panel in words, so nothing is lost, but a grassland and a forest may read alike to a player who needs the palette.

## What to do

- Give the ground pictures a colorblind form: draw each biome's ground from its palette row's colour (its `color` column) and a few fixed shades, or keep two sets and pick by `palette.colorblind`, so a biome whose row has a colorblind colour changes with it.
- `WorldMapPicture`'s caches are keyed by the palette in effect, so a switch repaints.

## Files

`src/render/sprites/art/world.ts`, `src/render/world-map.ts`.

## Tests

Unit: with the colorblind palette on, a `temperate_grassland` region's picture differs from the plain one and its dominant colour is the row's colorblind colour. Picture golden `gui-world-map` unchanged.

## Gates

lint, typecheck, docs:check; the unit test; every file under `test/golden/render/` byte-identical. Presentation only, no sweep.

## Done

`WorldMapPicture` recolours a ground whose row the palette in effect recolours (most common colour to the row's colour, others by the same ratio); keyed by that colour and by `palette.colorblind`. Gates: lint, typecheck, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (only `iso/gui-units` and `iso/gui-units-portraits` moved; `test/golden/render` byte-identical); CI run 48234303088 green, e2e: 55 passed.
