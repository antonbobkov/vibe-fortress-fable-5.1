# T-1305 — The graphical minimap's grass stays summer green in autumn and winter

**Source:** T-1286 (the map's grass takes its season) · **Size:** S · **Needs:** nothing · **Status:** open

## Why

T-1286 turns the graphical map's outdoor grass olive in autumn and a dull straw grey in winter (`ISO_GRASS_SEASON`). The minimap in the corner draws grass as `grass_green` all year (`ui/graphical/minimap.ts`), so in winter a grey-olive map sits beside a bright green minimap (`out/t-look-1-shots/T-1286-winter-after.png`).

## What to do

Draw the minimap's grass in the season's colour as the map does (the same lean of `ISO_GRASS_SEASON`), redrawn when the season changes.

## Spec

24 § The minimap and the level gauge (its colours).

## Tests

A minimap test that its grass colour in winter is the summer colour leaning toward the winter one; the minimap golden if its season is not spring or summer.
