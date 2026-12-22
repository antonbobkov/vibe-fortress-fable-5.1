# T-1385 — An island map keeps at least one land edge; no sand landings

**Closed:** 2026-12-22, in f3340f493.

**Source:** the owner's feature request, 2026-12-19 ("on island map leave at least one edge non-sea and get rid of sand bridges") · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1362 lays the sea along every map edge whose world-map neighbour is ocean. On an island that is all four edges, so arrivals (the starting party, caravans, raiders) could only come in over the three-column dry strips stage 2c lays across the sea (`SEA_LANDING_WIDTH`). The owner asked to drop those sand bridges and keep land on at least one edge instead.

## What to do

- Stage 2c (`docs/02-systems/03-terrain-and-mining.md`): when the sea would take every edge, leave at least one edge as land (no sea band). Choose it deterministically from the seed. Prefer the edge the starting party arrives from, or the one facing the nearest land on the world map.
- Remove the landings: no dry strips across the sea on any map. Drop `SEA_LANDING_WIDTH` and the sea-edge arrival rule, or keep only what a non-island coast still needs.
- Arrivals (`nearestEdgeTo` in 18 and the caravan, migrant and party edges) come in over a land edge. A civilization whose nearest edge is sea uses the nearest land edge.
- The site summary stays true (e.g. "the sea on three sides, with a sandy shore").
- Coasts with one or two sea edges keep working as now.
- Show the island (Deephollow, deep-8980-1) before and after, in graphics at 1920×1080. Show a caravan arriving over the land edge.
- Paired sweep: no timeline moves for the worse; the coastal standard seeds still embark.

## Decision

- **Where the rule lives: the local map spec, not world generation.** `localMapSpec` (02 § Local map specification) now derives `seaEdges` and `civEdges` together (`coastOf` in `src/systems/embark/spec.ts`); stage 2c, the trade, threat and immigration systems and the world map panel all read the spec, so they agree. `RegionRecord.nearestEdgeTo` keeps meaning "the edge toward the home"; world hashes do not move. A saved game keeps the spec (and map) it was made with.
- **Which edge an island keeps:** the edge the starting party arrives from (`nearestEdgeTo.mountainhome`), the first preference the work file names. It is deterministic from the world seed, and the home lies over land, so it also usually faces land. Deephollow keeps its east edge.
- **The nearest land edge** for a civilization whose nearest edge is sea: one of the two edges beside it, the one facing the civilization's home more on the world map (dot product of the region's step to the home with the edge's outward step), the next clockwise on a tie; the opposite edge only when both beside it are sea. A test spec without a world (`regionSpec`) has no home step and takes the clockwise one.
- **Arrival tiles keep off the sea on any edge.** With the landings gone, the land edge's ends lie where the sea bands of the edges beside it reach round the corner (Deephollow's east edge at y 0–9 and 86–95). `findEdgeTiles` (18) now skips a tile under water on any edge of a map with the sea (it asks whether the map has sea only once it meets a wet tile, so a map without sea is unchanged and pays nothing). Before, this was only on an edge the sea lay along; a coast's arrivals on its other edges could step in at the corner's water.
- **The site summary**: the island now reads "the sea to the north, south and west, with a sandy shore"; the "on every side" string is gone (`ui.site.sea_round`).
- **Not changed:** a ruin composed from a fortress made before this change on an island regenerates the site without its landings, so the landing's columns would count as changed tiles. Such a save is rare (an island fortress from the days since T-1362) and the ruin is cosmetic; no special case.

## Progress

- 2026-12-21 (branch `t-1385-island`): implemented. `coastOf` in the spec; landings and `SEA_LANDING_WIDTH` removed from stage 2c; `findEdgeTiles` keeps arrivals off the sea on every edge of a coastal map; world map panel shows the spec's arrival edges. Spec 01, 02, 03 (stage 2c, constants), 18, 20, 21, menus-and-world, algorithms/local-map-generation, schemas/system-state. Tests: `test/unit/terrain/t1385-island-land-edge.test.ts`; T-1362's test and `embark.test.ts` updated. Shots: `out/t-1385-island-shots/` (island east edge and south shore, before and after; a Hillfolk caravan arriving, before on the landing, after over the land edge; all 1920 × 1080 graphics).
- 2026-12-22: CI 51002335914 green (e2e 64 passed). Paired sweep 50997273898 against base 50413556533: pass, 0 of 80 timelines moved (the sweep's sites are inland fixtures; all 20 fortresses alive at year 1). Goldens re-recorded: `world-hashes` (the generated local map of test-1 region 603, a coast whose civilizations now come over land edges) and `iso/gui-world-map` (Ambermoor's panel names the land edges its civilizations arrive over). Done; closes T-1385.
