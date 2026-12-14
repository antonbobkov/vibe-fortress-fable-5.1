# T-1195 — After rain every tree and shrub stands on a bright dry diamond in a dark wet meadow

**Closed:** 2026-12-14, in 8977d0ab.

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 2) · **Size:** S · **Needs:** none · **Status:** open

## Why

Two hours of rain lay mud on the outdoor soil floors (06 § Weather: "sets `mud` on outdoor soil floors"), and the graphical map draws mud over outdoor grass as wet grass, its tone darkened `ISO_WET_GRASS_DARK` (23 § Graphical mode › Terrain). A tile holding a tree, a sapling or a shrub is not a floor, so 06 never lays mud on it, and the terrain layer draws the grass round the plant in its dry tone. After the first rain of the new fortress (`pt11-a`, day 10) the whole meadow is a step darker and every plant stands on a bright green diamond, at every zoom, by day and by night, until the mud dries:

- `out/t-playtest-11-shots/p03-d10-z2.png` (zoom 2, day 10), crop `k-wet-meadow-crop.png` of it at 2×;
- `u03-wagon-z4.png` (zoom 4, night of day 14): the pines on the right each on a pale square;
- `u01-help-1.png` (zoom 1): the forest reads as a grid of light tiles.

It is the most repeated shape on the surface after a rain, and it reads as a selection or a designation (chop marks are green diamonds too).

## What to do

In the renderer (no sim change, world hashes unchanged): draw the grass of a plant's tile wet when its tile would hold mud if it were a floor, read from its side neighbours on its level, as `ISO_PLANT_GRASS_SIDES` already decides whether a plant's tile shows grass at all: wet when at least `ISO_PLANT_GRASS_SIDES` of its four side neighbours are wet grass. No puddles on a plant's tile.

Not chosen: laying mud on plant tiles in 06 (moves the world hash and touches fire spread and walking).

## Spec

23 § Graphical mode › Terrain (the wet grass sentence).

## Tests

Unit (`test/unit/render/iso/`): an outdoor tree tile whose four side neighbours are muddy grass draws its grass in the wet tone; with dry neighbours, in the dry tone. Glyph goldens and world hashes unchanged; the graphics goldens with rain in view move.
