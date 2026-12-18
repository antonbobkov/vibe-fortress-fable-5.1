# T-1365 — The world map's start cursor now lands on wetlands

**Closed:** 2026-12-18, in e2fd46e94.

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

## Progress

- 2026-12-18 (branch `t-coast`): done. Among the sites that thaw and lack nothing within its reach, the cursor now takes the nearest of `START_SITE_EASY_BIOMES` (temperate grassland and forest), else the nearest of a biome not in `START_SITE_HARD_BIOMES` (wetland, desert, tundra, alpine), else the nearest. On `probe-1` … `probe-30`, `test-1` and `deep-8980-1` it starts on a temperate forest or grassland every time (probe-5: the forest 2018, two regions out, where it was the wetland 1947); `t1365-start-cursor-easy` pins it. With T-1362's sea counting as water, most of these starts lie on a coast.
