# The first ore: where it lies, how a hall finds it, and what a word is worth

**Date:** 2026-12-27 · **Task:** [T-1795](../../docs/archive/tasks/T-1795-the-first-ore.md) · **Tool:** `test/perf/t1795_first_ore.test.ts` (`T1795=1 npx vitest run -c vitest.perf.config.ts test/perf/t1795_first_ore.test.ts`, 80 seconds; it writes every place as a row)

Thirty standard worlds: the place the game offers first in each, and three others, 120 maps. No dwarf is played: tunnels are cut into the generated map by plain rules. A search counts as having found ore when a tile it cut has ore of iron or copper beside it, for a player sees no farther into rock than that. "The right rock" is rock that may hold such ore. The numbers are tiles dug, stairs included.

## The answer

1. **There is ore at every place.** Not one of 120 maps lacks iron or copper. So the page where the player chooses the place needs no warning.
2. **But nobody can see it.** The nearest lies some 20 tiles from the wagon and 7 levels down, and that is about where the first cavern begins. A tunnel shows one tile to each side: of the halls that dig 60 tiles at the first place, one in ten sees ore, and after 240 tiles about half at the best, by luck.
3. **With a miner who notices, nine halls of ten see ore within 90 tiles**, and half of them within 30. Before: one in five within 90, and half only after 174.

## Where the ore lies

The place offered first (30 maps):

| ore | none on the map | nearest, tiles from the wagon (half) | (nine of ten) | levels down (half) | its vein (half) |
|---|---|---|---|---|---|
| iron | 0 of 30 | 22 | 37 | 9 | 84 |
| copper | 0 of 30 | 27 | 44 | 12 | 55 |
| tin | 9 of 30 | 48 | none | 21 | 0 |
| coal | 9 of 30 | 29 | none | 4 | 0 |
| iron or copper | 0 of 30 | 20 | 27 | 7 | 86 |

The others (90 maps):

| ore | none on the map | nearest, tiles from the wagon (half) | (nine of ten) | levels down (half) | its vein (half) |
|---|---|---|---|---|---|
| iron | 0 of 90 | 25 | 43 | 11 | 80 |
| copper | 0 of 90 | 25 | 41 | 9 | 78 |
| tin | 11 of 90 | 36 | none | 14 | 0 |
| coal | 49 of 90 | none | none | 3 | 0 |
| iron or copper | 0 of 90 | 19 | 32 | 7 | 73 |

- A vein of iron or copper has half the time 54 tiles or more. A tenth of them are crumbs of one or two tiles.
- Tin and coal are missing from many maps. Coal lies in sedimentary rock alone. A hall without coal burns charcoal, and a hall without tin has iron, so neither shuts the game.
- On 5 of 120 maps no right rock lies above the first cavern.

## Before: a search with open eyes and nobody who speaks

The place offered first:

| search | halls | sees ore within 60 tiles | within 120 | within 240 | half see it by |
|---|---|---|---|---|---|
| A: two levels down, four arms of 60 | 30 | 10% | 10% | 13% | none |
| B: the first right rock, four arms of 60 | 28 | 7% | 11% | 21% | none |
| C: the first right rock and five deeper, four arms of 30 on each | 28 | 7% | 18% | 43% | none |
| E: two levels into the right rock, four arms of 60 | 28 | 14% | 25% | 29% | none |
| D: a stair down 12 levels, an arm of 30 each fourth | 30 | 23% | 37% | 53% | 174 |

No rule is good. The best goes deep, and it passes the caverns.

## How far must a miner notice

The share of halls with a word within 60 tiles dug, by how far a miner notices ore. The search takes no notice of what it is told:

| search | 6 tiles | 7 | 8 | 10 | 12 |
|---|---|---|---|---|---|
| two levels into the right rock, four arms of 60 | 61% | 75% | 79% | 89% | 93% |
| a stair 12 levels down, an arm of 30 each fourth | 70% | 77% | 80% | 90% | 93% |

Ten tiles is what the task asks for, nine halls of ten. A miner of the first seven has mining 5. So a miner without skill notices ore at 8 tiles, one of the first seven at 10, a proficient one (10) at 13, and nobody farther than 14.

## After: a hall that follows the words

The game's own rule in a plain search: a stair four levels down from the wagon, tunnels of 30 to the four sides, the same again four levels lower. At a word it goes to the level named and tunnels to the side named, and at the second word it counts the tiles.

The place offered first:

| who digs | halls | a word within 60 | half by | ore seen within 60 | 90 | 120 | 240 | half by | words till then (half, most) | a cavern opened before the ore |
|---|---|---|---|---|---|---|---|---|---|---|
| a miner of the first seven | 30 | 87% | 15 | 80% | 90% | 93% | 100% | 30 | 2, 3 | 17 |
| no skill | 30 | 63% | 45 | 60% | 70% | 87% | 100% | 54 | 2, 3 | 21 |
| a proficient miner | 30 | 90% | 5 | 87% | 93% | 97% | 100% | 23 | 1, 3 | 18 |
| nobody says a word | 30 | 0% | none | 20% | 20% | 30% | 53% | 174 | 0, 0 | 24 |

The others:

| who digs | halls | a word within 60 | half by | ore seen within 60 | 90 | 120 | 240 | half by | words till then (half, most) | a cavern opened before the ore |
|---|---|---|---|---|---|---|---|---|---|---|
| a miner of the first seven | 90 | 72% | 19 | 68% | 78% | 87% | 96% | 36 | 2, 4 | 42 |
| no skill | 90 | 57% | 46 | 57% | 68% | 78% | 90% | 52 | 2, 4 | 43 |
| a proficient miner | 90 | 84% | 8 | 80% | 89% | 94% | 97% | 27 | 2, 7 | 45 |
| nobody says a word | 90 | 0% | none | 10% | 18% | 22% | 40% | 339 | 0, 0 | 70 |

- Three words at the most were said until the ore was seen at the first places, and one or two as a rule.
- **In 17 of 30 halls a cavern was opened before the ore.** Those who search and hear no word open one more often (24 of 30), but it is a real price: the caverns begin 5 to 8 levels under the grass, and much of the ore lies as deep. So the words say "as deep as the caverns" when it is so, a vein above the caverns is told first, and the hint sends the player to Threats, where the depth stands.
- A look at the rock round a cut takes a tenth of a millisecond as a rule, and 2 ms for one cut in a hundred. Nothing is looked at between cuts.

## Played: the hall that found none

Forgehold of play-test 57 dug 250 tiles in its first year and found nothing. From a copy of its save of Spring 28 I played on by keys, with the four tunnels its player had ordered already, and did only what the words said.

- **Summer 9, Year 1.** The western tunnel is 24 tiles long. *Ragna Stormfist: "Tetrahedrite, an ore of copper, somewhere to the south, 9 levels down, as deep as the caverns. There is a green crust on the rock." The spot is marked.*
- The first stair, beside the mark, is refused: the tool says that it ends over open air. There is a cavern under the mark. So a tunnel of 11 to the south, and a stair there.
- **Summer 16.** Six levels down the stair: *Frida Stonefist: "Tetrahedrite, an ore of copper, 3 tiles to the west, 3 levels down. The rock is green all over here." The spot is marked.*
- **Summer 18.** Three tiles of tunnel to the west on that level: the ore is in the wall. And behind the wall is the second cavern, with magma in it.
- **Summer 19.** *Ragna Stormfist has found tetrahedrite.*

About 25 tiles from the first word to the ore. One thing I changed after this: the first hint was so long that in ASCII it pushed the miner's own line off the log. It is shorter now, and the line names the ore, the side and the depth first.

## Not measured

- Whether a second word at three tiles is better than one at four or two, the half day between two words, and the three days between words on gems and other ores.
- How many words a rich mountain gives in ten years to a proficient miner.
- Whole seasons with and without the words, in the sweep.
