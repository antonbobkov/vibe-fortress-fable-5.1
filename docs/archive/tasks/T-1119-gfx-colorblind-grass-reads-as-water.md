# T-1119 — Colorblind palette: the minimap's grass reads as water

**Closed:** 2026-12-10, in eae1c3f6.

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The colorblind palette moves `grass_green` to `#3A7A9C`, a steel blue, so that grass and the red and orange of danger stay apart. The minimap paints a grass tile `grass_green` and shallow water `water_2` (`#1890E8` in the colorblind palette). At the minimap's scale, one or two pixels a tile, the two blues are the same for every reader: on the played fortress's surface the river that runs past the wagon cannot be told from the meadow round it, and the minimap is how a mouse player finds the river at all.

The graphical map does not have the trouble: its ground is the terrain pictures' own colours (a khaki in the colorblind palette), so the map and the minimap also disagree on what colour grass is (the minimap blue, the map khaki), which reads as two different things.

## What to do

- Pick a colorblind grass that stays ΔE ≥ 15 (CIEDE2000) from `water_1`, `water_2` and `water_3` under deuteranopia and protanopia as well as from `danger`/`hostile` (23 § Palette names the pairs; add grass/water to them), and that is near the graphical map's colorblind grass so the minimap and the map agree. A dull olive or a light khaki both look right; check the world map's temperate ground, which uses the same row (24 § Accessibility and comfort).
- Or keep the colour and have the minimap draw water with a lighter edge; decide and write it in 23 § Palette.

## Tests

Unit: the palette test of the side-by-side pairs gains grass/water in both palettes. A minimap unit test paints a river through grass with the colorblind palette and finds the two colours ΔE ≥ 15 apart.

## Decisions (made in the work)

- **The colorblind `grass_green` is `#7C8C68`, a dull sage olive** (was the steel blue `#3A7A9C`). Chosen by a search over sRGB for the colour nearest the map's ground (the played fortress's meadow averages `#5A5F23` on the graphical map in both palettes) that keeps CIEDE2000 ΔE ≥ 16 from `water_1`, `water_2`, `water_3`, `water_7`, `danger`, `hostile` and `alert` for a trichromat and under deuteranopia and protanopia (Machado, Oliveira and Fernandes 2009, severity 1, in linear sRGB); the darker olives that come nearer the map are under L 40 and too dim for the glyph map's `"` on black. ΔE (normal / deuteranopia / protanopia): water_1 39/38/39, water_2 43/41/41, water_3 47/45/44, danger 37/23/16, hostile 40/17/16; the old blue was 12/13/14 from water_2.
- The minimap keeps drawing water as it did (no lighter edge). The graphical map's grass is tinted from the same row, so the two agree; the world map's temperate ground follows the row as before.
- `src/render/palette.ts` gains `simulateVision` and `COLOUR_VISION_PAIRS`; the grass/water and grass/danger pairs are in `SIDE_BY_SIDE_STATE_PAIRS` for both palettes. Spec: 23 § Palette, `glyphs-and-colors.md`.
