# T-1568 — Ten more animals, five more hooks, and the region's own fauna

**Closed:** 2026-12-24, in 7d6421a27, a11790a06.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** L · **Needs:** T-1566 · **Status:** open

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 2 without its panels. The hooks herd response, attack trait, quarry order, works terrain and passage; the ten rows of batch two; qiviut and nosehorn hide; the region record's fauna and the signature stage, which draws nothing yet (§ 4.3).

## Done when

Each of the ten does its habit in a test.

## Decision

The rules are 08 § Habits and § Fauna, and 01 § The signature set. Where they differ from the design:

- *Dams* dry the brook below them and are a way across. They flood nothing: water never rises over its banks (04). So the harm is thirst, not a drowned pasture. None stands within 8 tiles of what the fortress built, constructed or zoned, so a moat under a wall is safe; a moat with nothing built near it is a brook to a beaver; the `remove` designation takes one down for a log.
- *Doors.* Only a species with the word `O` passes an unlocked door: the monkeys. A door locked for an alert waits while a monkey stands in it, as for anyone. No animal breaks or unlocks one.
- *A herd's run* is one straight line, 20 tiles, half as fast again as its walk, and hits each creature in the way once for a blunt 15 less armour. It stops short of the map's edge and at anything it cannot pass, so walls turn it. Two is a herd.
- *A ring* goes for whoever strikes it only within 12 tiles. A crossbow further off shoots it at leisure (a trade-off, kept: docs/fun-features.md).
- *A smell* is the smokehouse, working or not; with none a butcher's shop with a body in it; with none any body or rotten thing. Miasma is not asked.
- *A passage* is rolled on the first day of spring and autumn, 700 in 1,000, told the day before. A new game's first season has no `SeasonChanged`, so none crosses in it. A passage sends no `AnimalSpawned`: the crossing is one line.
- *Traits.* Two words more in the trait's `fauna`: `comes N` (a species its biome lacks) and `any peril`. `beastwood`'s wargs come at any peril, in the woods that have wargs.
- *The set of a region* is drawn on a stream of the region's own, not one stream over all regions in order, so it is a function of seed, region and content, and an old world needs no upgrade. The pool leaves out what the region lacks the water or the peril for, or a trait bans, before the draw. The record is there only where there was a draw: no world's hash moves. The largest pool is taiga's, six with the goose, so nothing is drawn.
- *The site screen* lists a later animal only where the region has it: no beaver without a brook, no warg under peril 2. The rest of the panels are T-1570's.
- *Qiviut* makes whatever cloth makes but the cloak, whose recipe names wool cloth.

## Tests

`test/unit/animals/t1568-more-animals.test.ts`: each of the ten does its habit, two of them saved and loaded in the midst of it; the hides, the cold. `test/unit/worldgen/t1568-region-fauna.test.ts`: the set.

*Old seeds.* The flat world at ticks 1000 and 5000 is the old one, creature for creature and tile for tile, but for the hunting list (three new species) and the rolls on `08.fauna`. The world hashes and T-848's are recorded anew for those two; the world maps' and the local map's hashes did not move.

## For the sweep (T-1574)

- Thirst and wells in regions with a brook, below dams; a dam as a bridge for raiders; the water's load.
- Saiga, up to forty at once: ticks, paths, the cap on creatures, and wolves that follow.
- Dwarves killed by wargs in regions of peril 2 and more, and by herds; crops trodden.
- Monkeys in the hall, and an alert's doors held open by one.
