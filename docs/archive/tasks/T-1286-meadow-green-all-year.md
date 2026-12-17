# T-1286 — The meadow's grass stays summer green in autumn and winter

**Closed:** 2026-12-16, in 9b604867c.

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

## Mock-ups

`reports/designs/2026-12-16-look-fixes-1.html` § T-1286. These are Silverstair's surface at noon of Day 11 of Autumn and Day 1 of Winter (play-test 16's save played on), and the Meadow playground in summer, autumn and winter, drawn by the game at 1920 × 1080. The code is on branch `t-look-1-mockups`.

- **A, season tint.** The grass tone leans 45% toward `#A69A52` (golden olive) in autumn and 60% toward `#9C987E` (pale straw grey) in winter, the same for every biome. Spring and summer are unchanged.
- **B, A and dead tufts.** From autumn the flowers go (half in autumn, all in winter), and 12% or 25% of tiles show straw and brown tufts. At zoom 1 and 2 the tufts read as specks. B also parts from glyph mode's flowers and from 07's flower count.

## Decision

**Option A** (orchestrator's agent pick, 2026-12-16). It ranks first for readability: the season reads at a glance with no clutter. It fits the art: the meadow keeps its smooth patches and its flowers, and summer is untouched. Cost is trivial: one kept blend per tone, and no new art. The tint is global, not per biome: dry biomes start from `grass_dry` and take the same lean.

## Progress

Done on branch `t-look-1`. `SurfaceVariety.grassInSeason` leans the graphical map's outdoor grass tone toward `ISO_GRASS_SEASON`'s colour for the season (autumn `#A69A52` at 0.45, winter `#9C987E` at 0.6; spring and summer none); the terrain layer draws it, and a new season already rebuilds every chunk. Glyph mode is unchanged. Spec: 23 § Graphical mode › Terrain and its table. Test: `test/unit/render/iso/t1286-grass-season.test.ts`. The minimap's grass stays green: `T-1305-minimap-grass-season.md`. Screenshots: `out/t-look-1-shots/T-1286-{autumn,winter,summer-meadow}-{before,after}.png` (summer's map byte-identical), glyph check `glyphs-winter-{before,after}.png` (byte-identical).

Frame times in headless Chromium (Measure, suite graphics; before run 49968577588 on master's code, after run 49971888721), median ms normalised to the reference fortress's still frame: reference fortress, one item moving 2.85 → 2.70, at 4× 6.02 → 5.58, at 4× at zoom 1 7.25 → 7.15, at 4× at zoom 4 4.41 → 4.13; played fortress, still 2.08 → 2.38, at 4× 3.99 → 3.68. No change beyond the runners' spread, all far inside 16.7 ms.
