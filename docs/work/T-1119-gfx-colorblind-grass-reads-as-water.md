# T-1119 — Colorblind palette: the minimap's grass reads as water

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The colorblind palette moves `grass_green` to `#3A7A9C`, a steel blue, so that grass and the red and orange of danger stay apart. The minimap paints a grass tile `grass_green` and shallow water `water_2` (`#1890E8` in the colorblind palette). At the minimap's scale, one or two pixels a tile, the two blues are the same for every reader: on the played fortress's surface the river that runs past the wagon cannot be told from the meadow round it, and the minimap is how a mouse player finds the river at all.

The graphical map does not have the trouble: its ground is the terrain pictures' own colours (a khaki in the colorblind palette), so the map and the minimap also disagree on what colour grass is (the minimap blue, the map khaki), which reads as two different things.

## What to do

- Pick a colorblind grass that stays ΔE ≥ 15 (CIEDE2000) from `water_1`, `water_2` and `water_3` under deuteranopia and protanopia as well as from `danger`/`hostile` (23 § Palette names the pairs; add grass/water to them), and that is near the graphical map's colorblind grass so the minimap and the map agree. A dull olive or a light khaki both look right; check the world map's temperate ground, which uses the same row (24 § Accessibility and comfort).
- Or keep the colour and have the minimap draw water with a lighter edge; decide and write it in 23 § Palette.

## Tests

Unit: the palette test of the side-by-side pairs gains grass/water in both palettes. A minimap unit test paints a river through grass with the colorblind palette and finds the two colours ΔE ≥ 15 apart.
