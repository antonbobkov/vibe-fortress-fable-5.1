# T-1762 — What lives in the caverns lives on shelves, and can never come

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 2 · **Kind:** fault, balance · **Severity:** high: the danger that the game warns of does not exist · **Size:** M, with a measured run · **Needs:** T-1746's squads that gather would help · **Status:** done

## What was seen

- **Hall A**, peril 1: three caverns open for up to five seasons. "13 monsters, none can reach the halls", to the end. Not one came.
- **Hall B**, peril 4: cavern one opened with no door, no squad and the alert at Calm, on purpose. "Cavern 1 is open … What lives there can walk in." In sixteen days nobody came.
- **The third cavern** has "no monsters" at all, while Help says "each deeper and worse than the last".
- I dug to four cave crawlers that had walked to and fro on one ledge for a year. Eleven soldiers stood right under them for three days, some with crossbows, and **nobody shot**. The panel: "The Cold Bolts cannot reach the cave crawler: no way leads there."
- When I built them a ramp they were a real threat: a cat, the builder and two soldiers dead for two crawlers.

![Crossbows under the crawlers](../../../reports/audits/2026-12-26-playtest-53/5-crossbows-under-the-crawlers.webp)

## Cause

`getWalkableCavernTiles()` (`src/systems/threats/caverns.ts:70`) looks for floors **inside** the cavern's band: z18 to 22, 11 to 14, 5 to 8. The cavern's real floor lies **one level under** the band, at z17, 10 and 4 (03 stage 6; T-1663 met the same step). So the first monsters and all who come later are laid on the ledges, and no ramp leads down from a ledge.

Counted in six halls of five play-tests, cavern one:

| Save | Floor at z17 | Ledges at z18–22 | Ledge tiles joined to the largest walkable piece |
|---|---|---|---|
| Craghearth (39) | 2,652 | 712 | 0 |
| Wolfgate (38) | 2,865 | 480 | 0 |
| `p42-y2` | 3,083 | 1,103 | 0 |
| `p43` | 2,822 | 546 | 0 |
| `p44-y3` | 3,103 | 1,135 | 36 |
| `p48-y2` | 1,659 | 1,132 | 0 |

No cavern monster stood on a floor level in any of them. Caverns two and three: 0 joined, in all six.

The crossbows: `lineOfSightRanged()` (`src/systems/combat/ranged.ts:190`) lets nobody shoot at a target on a higher level. It is the rule, not a slip.

T-1259 and T-1352 saw the pockets and took them for the cavern's shape.

## What to do (own pick)

- **Lay them on the cavern's ground.** Use `cavernOver()`, which T-1663 made, in place of the band. Crawlers and trolls on the floor; stalkers too. **The spider keeps her shelf**: a lair over the wood is right, and she shoots webs from it.
- **Not all at once.** T-461 saw 18 crawlers kill a hall of 43. So first measure: open cavern one in Year 2 behind a door and a squad, behind a door alone, and with neither, at perils 1 and 4. The first should win with wounds, the second be shut in and safe, the third lose dwarves. If the third loses the hall, lower the cap of 10 crawlers before the start count.
- **The far shore first**: at the breach none within `SPAWN_MIN_DISTANCE` of the way in, as the later ones have it already.
- **Cavern three**: Help should not promise what is not there. Either a few of cavern two's kinds live there too, or Help says "the third has fire".
- Saves there are: their monsters stay where they are. Those who come later land on the floor.

## How to reproduce

Open Threats in `A20-room-with-a-view` or `W02-open` in `out/t-playtest-53-saves/`. `A26-archers-idle` has the soldiers under the crawlers, `A27-ramp` the ramp.

## Done when

On a new map most of cavern one's monsters can walk to a stair cut down to its floor. A run of a season with an open cavern has at least one come up. The three measured cases are in the task.

## Decision

They lie on the cavern's ground and come up. The spider keeps her shelf. In an older save those who lie there stay; whoever comes later is laid on the ground.

**The numbers**, measured over a season with cavern one opened in five halls of Year 2 and 3 (`test/perf/t1762_open_cavern.test.ts`, GitHub runs 51999317177, 52000780734 and 52004651246; no raid or beast beside it). The last run, four halls at perils 1, 3 and 4 with 12, 15, 25 and 31 dwarves, six games each:

| What stands at the way in | Games with a death | Killed, of 498 dwarves | Half the hall or more lost | Beasts slain |
|---|---|---|---|---|
| no way in (the measure of the season itself) | 1 of 24 | 1 | 0 | 1 |
| a locked door, no soldiers | 0 | 0 | 0 | 0 |
| a door and the squads behind it | 1 | 3 | 0 | 4 |
| a door, the squads at the foot of the stair, gatherers and woodcutters at work below | 9 | 19 | 0 | 36 |
| nothing, and the alert and the squads after the first death | 13 | 34 | 1 | 35 |
| nothing, and nobody ever answers | 13 | 93 | 2, one of them lost | 21 |
| nothing, and a wall on the fourth day | 10 | 63, by those already in | 2, one of them lost | 12 |

- After the wall nobody came in, in any game. At peril 0 (six games each) nobody came in and nobody died.
- The first walked in between 7 hours and 26 days after the breach, half of them within 27 hours.
- With the old numbers (ten crawlers, two packs of 3 to 5, seeking at any distance) five came together within eight hours and took halls of 12, 15 and 25 almost whole. So: **crawlers 2, cap 3, 30‰ a day** (was 2 packs of 3–5, 10, 80‰); **stalkers 2, cap 3, 30‰** (3, 6, 60‰); **trolls 1, cap 2, 20‰** (2, 4, 40‰). A hall of 68 with cavern two open lost up to 42 with the old numbers of cavern two, up to 15 with these.
- **Cavern three** has one stalker and one troll, cap 2 each. In 27 games over three halls one of them came up, after 26 days, and killed six of a hall of 68 that never answered.

**What changed besides the numbers**

- `CAVE_SEEK_RADIUS` counts tiles from the beast, levels too, and is 20. It was 30 levels off the band at any distance across the map: the whole cavern set out at once.
- **The far shore** is 40 tiles (`CAVE_FAR_SHORE`), or `SPAWN_MIN_DISTANCE` where there is no room.
- One that finds the way shut lets it be for two hours and goes home, and tries again when it comes by. Behind a door that is shut, locked or not, they mostly do not climb the stair at all. A troll takes no stair and breaks a locked door it stands beside.
- It takes up a fight only with whom it sees. Before, it ran at a dwarf behind a wall, lost it on the way round and stood there for good.
- **The Hearth alert and forbidden traffic** work below: in 22 of 24 games everybody was out of the cavern eight hours after the alert, in one a straggler came two hours later, and in one, after a bad fight, somebody was still below at the season's end (not looked into; a second play of it had nobody). With the way forbidden no gatherer went down.
- **A beast on a shelf above:** nobody shoots upward, as before. The kill order says "no way leads up there, and nobody shoots upward. A ramp or a stair would do."
- Help has it: "A shut door holds all but a troll; a wall closes the way again."

Tests: `test/unit/threats/t1762-out-of-the-cavern.test.ts`, two more in `kill-order-held.test.ts`.
