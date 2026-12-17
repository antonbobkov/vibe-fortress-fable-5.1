# T-1286 — The meadow's grass stays summer green in autumn and winter

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 8) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

Trees change with the seasons (23 § Plants: spring, summer, autumn, winter), and the autumn trees are lovely: orange, gold and brown crowns. The grass does not: spec 23 tints it by the biome's grass tints and patches only, with no season. So on Silverstair on Day 1 of Winter, Year 4, at −5 °C with the river frozen, the surface is the same lush green as in summer, under bare trees (`reports/audits/2026-12-16-playtest-21/winter-green-meadow.webp`). The Meadow playground shows it side by side: `grass-summer.webp` and `grass-winter.webp` differ only in the trees.

Until snow lies, a winter screen looks like summer with dead trees, and the season reads only from the status bar.

## What to do

Mock-ups of the Meadow playground and Silverstair's surface in each season at zoom 1 and 2, then a pick:

- **A.** A season tint on grass: a little yellower in late summer, olive and tan in autumn, a dull grey-green in winter, by the biome's row.
- **B.** A, and a share of the grass tiles brown (dead tufts) in winter.
- **C.** Keep it.

## Spec

- 23 § Compositor step 2 (natural outdoor surfaces) and § Isometric view (floors), the season's tint.
- `regions-biomes-and-traits.md` § Biome surface, if the tints are a biome's.

## Tests

Goldens of a meadow in winter, if a change is picked.
