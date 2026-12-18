# T-1362 — Decide: an island fortress has no sea; the local map is forest to every edge

**Closed:** 2026-12-18, in e2fd46e94.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 7) · **Size:** L · **Needs:** a decision, then mock-ups for the owner · **Status:** open (decide)

## Why

On seed `deep-8980-1` I embarked on Deephollow (8,18), a one-region islet off the west coast with ocean on every side (`coast-site.webp`). The world map shows it as a green dot in the sea.

- The site summary says "No water on the surface: drink what you bring or brew; dig down to a cavern lake." It lists 2,028 trees, loam and clay, "Climate warm".
- Every civilization's line says "no land route; arrives from the E edge", and caravans and migrants come over the edge as on any land site (01: the route sets peril, not arrival).
- The local map (`coast-arrival.webp`) is a 96 × 96 temperate forest to all four edges. It has no sea, no beach and no salt water. No surface tile holds any fluid, so there is nothing to fish but the cavern lake.

The spec agrees: I found nothing in 01 or 03 that puts a neighbouring ocean on the local map, which 03 builds from the region's own biome. So a coast or island start plays exactly like an inland forest. The world map offers islands and coasts on almost every seed, and a player who picks one for the sea gets none.

## Options

1. **A shore on the local map.** For each edge whose neighbour region is `ocean`, lay a sea band: ocean water (level 7, a source at the map edge, as a river's) over a sand beach falling from the surface to sea level over a few tiles. A one-region island gets four. Needs: salt water (not drinkable without a still, or drinkable as brackish), sea fish in the fishing table, the shore in the graphics (sand, surf), and the arrival edge kept on land.
2. **Coast as a trait.** A `coast` trait on embarkable regions beside the ocean, with the same shore as 1 but only some of the time, and named in the summary.
3. **Say it.** Keep the maps as they are and have the summary say "Coast: the sea is not on the map". Cheap, but the choice of site then means less.
4. **Leave it.**

My pick is 1, with fresh water still needing a lake or a still (sea water not drinkable). It is the largest change here; it needs a design and mock-ups first.

## Spec

- `docs/02-systems/01-world-generation.md` (ocean regions, civilizations' arrival).
- `docs/02-systems/03-terrain-and-mining.md` (the local map's stages; rivers as the model for an edge-fed body of water).
- `docs/02-systems/04-fluids.md` (salt water, if 1).
- `docs/02-systems/09-hunting-gathering-fishing.md` (fishing), `docs/02-systems/23-rendering.md` (the shore).
- `docs/02-systems/02-embark-and-loadout.md` (the site summary's water line).

## Tests

- A worldgen test: a region with an ocean neighbour on its west has sea along the local map's west edge, and the arrival edge is land.
- A site-summary test for the shore line.

## Decision

2026-12-18, by the orchestrator: an islet or coastal site gets sea on its local map along the sides the world map shows as ocean, with a shore of sand. Size L; after T-1356..T-1361.

## Progress

- 2026-12-18 (branch `t-biome-fixes`): not started. The batch's other six tasks took the time; this one (size L: a new local-map stage for sea along the ocean sides, a sand shore, the arrival edge on land, the summary's line) stays open for its own branch.
- 2026-12-18 (branch `t-coast`): done. A new local-map stage 2c lays the sea along every edge whose neighbour on the world map is ocean (`LocalMapSpec.seaEdges`): a band about 12 columns wide with a wandering coastline, joining the map's one water surface, shelving to 3 levels deep, fed by sources on the map's edge, over a shore of bare sand that climbs a level every two columns. A landing (a three-column dry strip) crosses the sea on each edge a civilization or the party comes from, and arrivals on a sea edge only take dry tiles, so they step ashore there. The sea is fresh enough to drink (logged in `fun-features.md`; salt water is `T-1368-salt-sea`), holds herring, and the site summary names it ("the sea on every side, with a sandy shore"). Bare sand draws in one tone in both displays. Every standard seed's default region (the first land region in id order) lies on the coast, so every generated world now has a sea.
- 2026-12-18 (branch `t-coast`): CI 50322165814 green (e2e 64 passed). Paired sweep 50335845911 against the master base 50317946125: pass, 0 of 80 timelines moved (the sweep's fortresses lie on inland fixture sites, so the sea never reaches them). Shots before and after, Deephollow and Greenmoor, graphics (two zooms) and glyphs: `out/t-coast-shots/`.
