# T-1649 — The fight on the small map: the cave, sneak and storm, the turn-back order

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1645, T-1646 · **Status:** open

## What to do

§ 4.2 cave, § 5.5. The cave ground, the raiding party's purpose, beasts asleep and awake, turning back, carrying the downed.

## Done when

A party of seven takes most caves of its strength and loses to a much stronger one, by the game's own combat.

## Progress

- The shapes (`src/core/pocket.ts`), the cave's ground (`src/systems/sorties/ground-cave.ts`), the numbers and who stands there (`src/systems/sorties/fight.ts`), the party's conduct (`src/app/pocket-party.ts`), the world and the result (`src/app/pocket.ts`).
- Rules in [27](../../02-systems/27-sorties.md) § The fight. Tests in `test/unit/sorties/t1649-cave-fight.test.ts`.
- Measured with `test/perf/t1649_sortie_odds.test.ts` on GitHub, runs 51820060875 and 51821126320 (`suite=cases`).

## Why turning back hardly helped in the spike

1. A holder with a target keeps it while it can see it, and most beasts are faster than a dwarf. The chase never ended before the edge.
2. Soldiers on `hold` stop for whoever is beside them. Some walked, some stood and fought.
3. The fallen were left, and a fallen dwarf bleeds out in 50 to 100 ticks. Nine deaths in ten were bleeding: 602 of 684 in the first runs here.

Now a comrade stops the bleeding and carries the fallen one, everybody leaves at once and strikes as he goes, and a beast turns round at `DEN_LEASH`. With a leash of 7 a retreat cost nothing. At 14, green dwarves in leather who turn at the first one down still lose 0.3 to 1.2 of their number at strength 7 to 9, dead or left; fighting on costs them 1.9 to 4.6. The first two causes are read from the code, the third is counted.

## Changed from the design

- A sneak goes in when the holders sleep, by night at a wolves' den. The design sends every party in at first light, when wolves are up and a sneak could not be.
- The first holder that hears a sneak wakes all the rest. Without it a sneak in mail was simply the better storm: the sleepers were killed one by one.
- 18's own waking of a guardian (12 tiles, through rock, and by sight) is off for these beasts; they listen by 27's rule. One line in 18's `memberThink`.
- A cave's number of beasts goes by size to the nearest, not `⌈size / 45⌉`. By the old rule a warg counted for two, and four wargs were a strength of nine that hardly hurt anybody.
- A beast lets a leaving party go at 14 tiles from its lair.
- The medic needs no counted dressings on the small map.
- The party stays on the ground until tick 1700 at most, to take what it can. A dwarf may take one heavy thing alone.
- Animals never enter the cave. They wait at the camp and are loaded there.
- An empty place ends as `empty`, a sneak nobody noticed as `slipped_out`.

## Left for others

- T-1650: writing `takings`, `bodies`, `fates` and `remains` into the hall. `back` holds the hall's own people, animals and things; what a dead one had on has him as its `carriedBy`. An animal not in `back` did not come home.
- T-1651: lines from the moments, and watching the fight.
- T-1655: the camp and the hold; the `stockade` ground is still the spike's.
