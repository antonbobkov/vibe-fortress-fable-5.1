# T-1251 — A farm plot short of seeds says it has none

**Closed:** 2026-12-16, in b9ad416e8.

**Source:** play-test 15 (`reports/audits/2026-12-15-playtest-15.md`, finding 4) · **Size:** XS · **Needs:** — · **Status:** open

## Why

On summer 1, "Farm plot #1 has no flax seeds." came while Stocks showed "flax ×9 … Usable 37 of 46: 9 reserved" (`reports/audits/2026-12-15-playtest-15/plot-no-seeds.webp`). The plot had 21 tiles. All 9 flax seeds were already reserved by planting jobs on 9 of them, so the other 12 tiles found no free seed and `PlotNeedsSeeds` fired (`src/systems/plants/producer.ts`). The line is true for those 12 tiles. But it reads as "there are no flax seeds", while 9 sit in the stockpile and planting is under way. A player reading it would go and buy seeds they do not need. A "has no turnip seeds" line came in autumn too; I did not check its stock.

## What to do

- When some seeds of the crop are reserved for this plot's planting (or some tiles are planted), word it as a shortfall: "Farm plot #1 is short of flax seeds: 9 being planted, 12 tiles wait." Keep "has no flax seeds" for the case where none is in stock or reserved.
- Or name the count only: "Farm plot #1 needs 12 more flax seeds."

## Decision

The note counts the plot's tiles: `PlotNeedsSeeds` carries `planting` (tiles with a `plant` job) and `waiting` (tiles left without a seed). With some tiles being planted it reads "Farm plot #1 is short of flax seeds: 9 being planted, 12 tiles wait." (`announce.plot_short_of_seeds`); with none it keeps "Farm plot #1 has no flax seeds.". The simulation is unchanged.

## Spec

- `docs/02-systems/07-plants-and-farming.md` § Registrations: the `PlotNeedsSeeds` note's words, with the event carrying the tiles still waiting (or the UI reading them).
- 24 § the seed-shortage note ("A seed shortage names the farm plot's ordinal").

## Tests

- A unit test: a plot of 21 tiles, 9 seeds in stock. After the planting jobs reserve them, the note says the plot is short (with the count), not that it has none.
- With 0 seeds in stock, the note is unchanged.
