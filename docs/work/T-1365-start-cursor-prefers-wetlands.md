# T-1365 — The world map's start cursor now lands on wetlands

**Source:** T-1361 (branch `t-biome-fixes`) · **Size:** S · **Needs:** a decision · **Status:** open

## Why

The world map puts its cursor on the region nearest the centre that lacks no essential and has no frostbite on the first night (`ui-screens/menus-and-world.md` § World map; `startCursor` in `src/ui/screens/world_map.ts`). A wetland used to lack water, so it was skipped. Since T-1361 a wetland lays shallow marsh pools and no longer lacks water, and wetlands are common near the centre: on the golden worlds the cursor moved from Wolffen (taiga, temper 2) to Mirefield (wetland, temper 0), and on the large-screen world map to Sallowfield (wetland, peril 3, crocodiles). The embark golden now embarks at Mirefield.

A wetland is a fair first site (water, reeds, peat, clay), but it has crocodiles and mud, no stone near the surface (four levels of soil), and its pools freeze in winter.

## Options

1. Keep it: a wetland with water is a good start.
2. Rank the start sites as the tutorial does (fewest lacks, lowest peril, a river, the fewest traits), so a gentle site wins over the nearest.
3. Skip `wetland` for the start cursor only.

## Spec

- `docs/04-implementation/ui-screens/menus-and-world.md` § World map (the start cursor).

## Decision

2026-12-18, by the orchestrator: the default start cursor should land on an easy start. Score temperate grassland and forest above wetland, desert, tundra and alpine sites when picking it; any biome stays pickable by hand. A test pins that the default cursor on the standard seeds is not a wetland.
