# T-1385 — An island map keeps at least one land edge; no sand landings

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
