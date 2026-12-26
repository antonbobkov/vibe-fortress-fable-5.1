# T-1762 — What lives in the caverns lives on shelves, and can never come

**Source:** [play-test 53](../../reports/audits/2026-12-26-playtest-53.md), finding 2 · **Kind:** fault, balance · **Severity:** high: the danger that the game warns of does not exist · **Size:** M, with a measured run · **Needs:** T-1746's squads that gather would help · **Status:** open

## What was seen

- **Hall A**, peril 1: three caverns open for up to five seasons. "13 monsters, none can reach the halls", to the end. Not one came.
- **Hall B**, peril 4: cavern one opened with no door, no squad and the alert at Calm, on purpose. "Cavern 1 is open … What lives there can walk in." In sixteen days nobody came.
- **The third cavern** has "no monsters" at all, while Help says "each deeper and worse than the last".
- I dug to four cave crawlers that had walked to and fro on one ledge for a year. Eleven soldiers stood right under them for three days, some with crossbows, and **nobody shot**. The panel: "The Cold Bolts cannot reach the cave crawler: no way leads there."
- When I built them a ramp they were a real threat: a cat, the builder and two soldiers dead for two crawlers.

![Crossbows under the crawlers](../../reports/audits/2026-12-26-playtest-53/5-crossbows-under-the-crawlers.webp)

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
