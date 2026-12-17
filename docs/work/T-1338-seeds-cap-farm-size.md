# T-1338 — Decide: a farm can never outgrow the embark's seeds, and nothing says where more come from

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 4) · **Size:** S–M · **Needs:** an owner decision · **Status:** open

## Why

07 § Seeds: "one harvest, one seed, always" (`SEEDS_PER_HARVEST` 1). Seeds also come from wild shrubs of crop species (`wildSeedPermille`), the embark and caravans. So a farm's size is fixed by the seeds it starts with, unless the player gathers lucky shrubs or trades.

At Brambleford over three years:

| Seed | Embark | Spring, Year 4 (in stock and sown) |
|---|---|---|
| barley | 10 | 10 (all in the ground) |
| turnip | 10 | 10 |
| strawberry | 10 | 10 |
| dimcap | 20 | 20 |
| flax | 10 | 0 (frost, see the late-replant finding) |
| cavewheat | 10 | 10 (never planted) |

- The underground plot #3 is 66 tiles. It has held 20 dimcap all game. Every season the log said "Farm plot #3 has no dimcap seeds", while about 190 dimcap (the crop) sat in stock.
- Farm plot #4 was 47 tiles for 10 strawberry seeds.
- A 361-tile gather zone in Year 3 gave one nettle seed.
- Caravans could not help: three left for want of a depot, which is a separate matter.

Nothing in the game says how to get more seeds. The plot panel says "no dimcap seeds" and shows "(0)". The hint "Harvest returns one seed" explains why harvests don't add seeds. A player reads it as "seeds are scarce", not "your farm is as big as it will ever be".

The food economy didn't suffer: 20 dimcap and four small surface plots fed 9–10 dwarves with a surplus that rotted. So this is about legibility and the long game, not hunger.

## What to decide

- **A. Keep the rule and say it.**
  - The plot panel's seed line names the sources: "dimcap (0): seeds come from harvests (one each), wild dimcap, or caravans".
  - The "has no seeds" note comes once per plot per year, not every season, while the plot's other tiles are growing.
- **B. Let a good harvest grow the seed stock.** For example, `SEEDS_PER_HARVEST` becomes 1, plus 1 per 10 farming skill levels, or a seed-saving recipe at the farmer's workshop ("Save seed: 3 dimcap → 1 dimcap seed"). This changes the balance; it needs a three-year run.
- **C. Both.**

## Spec

- `docs/02-systems/07-plants-and-farming.md` § Seeds, § Player-facing (the `PlotNeedsSeeds` note, the plot panel).
- `docs/03-content/balance.md` if B.

## Tests

- A: a UI test of the panel line, and an announcement test that a plot with tiles growing reports a seed shortage once a year.
- B: a three-year economy run on Actions, with the seed and food curves.
