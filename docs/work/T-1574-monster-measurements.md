# T-1574 — Measure the new animals and the visits

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** T-1568, T-1571 · **Status:** open

Part of [T-1564](T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

What § 12 leaves after the build tasks: dangerous arrivals a year by biome, wildlife deaths at peril 0, what rats and each habit cost, a passage of forty and tick time, the paired sweep.

## Measured already

By t-loose-ends, 2026-12-24, with `test/perf/loose_ends_probe.test.ts` in the sweep's own games:

- **Wargs:** 17 came to 6 of 12 halls in two years (7 of taiga, 5 of dark forest, peril 2) and killed one dwarf. Wolves killed 17 there.
- **Stampedes:** none in 20 two-year games of cold steppe and temperate grassland, so nobody was trodden.
- **A passage:** 15 to 28 saiga cost at most 0.9 ms a tick over the days beside it (2.4 ms in all). None can come on the sweep's 48 × 48 map, where no edge is `SPAWN_MIN_DISTANCE` from the hall: `LE_HERD=1` lets them in, but they take fright at the hall and leave within a day. On the game's 96 × 96 map eight of eight came, and seven crossed whole in 3.5 days.
- **Dams:** no thirst and no bridge; they hold nothing back ([T-NEW](T-NEW-beavers-dam-nothing.md)).

Left: arrivals a year by biome, deaths at peril 0, rats and the other habits, the paired sweep.

## Done when

Each figure of § 12 is measured, and what was off is changed.
