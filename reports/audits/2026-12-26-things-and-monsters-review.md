# Named things, inspired masters, great beasts and sieges that breach, read as a whole

**Date:** 2026-12-26 · **Branch:** t-review-things · **Base:** t-batch-next c8457c003, later cafca1b6c · **Spec:** [10](../../docs/02-systems/10-dwarves.md), [13](../../docs/02-systems/13-items-and-storage.md), [18](../../docs/02-systems/18-threats-monsters-and-raids.md)

Many agents built these four side by side: artifacts and the masters who make them; the great beasts; the sieges with ladders, picklocks and catapults; the creatures that fly. This is one reading of them together, for faults a player can meet where two of them touch each other or something older; and a script that plays halls by chance and looks at them every day.

## Summary

- **Nineteen faults were found and mended**, each with a test that fails without the mend. None needed a new feature. One new number: a builder waits two hours at most.
- **A soldier could vanish for good.** Taken out of his squad while a raid gathered, he left with it and was in no list of it afterwards. To disband the squad then stopped the game.
- **Two sieges could not leave.** One raised a ladder, went over the wall, and had the ladder pushed down behind it: 29 raiders stood in a closed room for two days and then were gone, with 34 of the hall's things. Another arrived inside a troll's stones on the edge of the map and was never over.
- **Things with a name went astray in bins.** A robber who took a bin with an artifact in it could be robbed of it by a soldier's equipment order, or got away with it as a nameless thief, so that no raid could win it back.
- **A master with an idea lost it on the first day of a raid.**
- **Saves held.** Every day of every hall was saved, loaded and compared, and every seventh day save and hall were played on side by side. The two never differed.
- **Three things are filed** and nothing is left open that breaks a hall.

## Faults, in the order a player would mind them

Lines are those of the finished branch.

| # | What the player met | Where | Mended |
|---|---|---|---|
| 1 | A soldier who was taken out of his squad after a raid was ordered, and before it left, walked off with it and was never heard of again: in no fight, not among the dead, and counted as away for ever. A squad disbanded in that time stopped the game with an error as the raid left. | `src/systems/sorties/road.ts:252`, `src/app/sortie-record.ts:105` | He stays at home and the others go. With fewer than two left the raid is called off. |
| 2 | A siege went over a wall by a ladder, and the ladder was pushed down behind it. When it turned home it stood where it was for two days, then vanished from inside the hall with its loot. Whoever ran for his life behind a wall stood still too. Found by the five years of raids (hall `three-years-p2-6`). | `src/systems/threats/siege.ts:256` | They go back over the bare wall, one at a time. That siege is off the map in 16 hours, on foot. |
| 3 | Raiders came onto the map inside what stood on its edge (a troll's stones, a boulder heap, a wall). They were shut in for good, and the siege never ended. | `src/systems/threats/parties.ts:321` | Such a one comes in on the nearest free ground. |
| 4 | Whoever stood on the tile where a dawn troll was turned to stone, or where it left its heap, was shut in the stone for good: a dwarf who fought it hand to hand as the sun came up, or what lay there. | `src/systems/buildings/build.ts:1764` | They step aside, as for any building. |
| 5 | A master who had an idea in mind and was sent on a raid, or was held captive, lost it on the first day. | `src/systems/dwarves/inspiration.ts:473` | He keeps it for its usual time. The bench he had asked for is let go the next day. |
| 6 | Raiders took a bin with an artifact in it. The next order of a soldier's equipment pulled the artifact out of the robber's arms; or it was gone, "stolen by a thief", with no line in the grudge book, and could never be won back. | `src/systems/combat/equipment.ts:181`, `combat/bearer.ts:116`, `items/index.ts:553`, `sorties/grudge.ts:131` | It stays with the robber, is told as looted, and is in the grudge book. |
| 7 | Another thing that happened to bear the name of a lost artifact took its place in the list: "regained", and its grudge struck out. | `src/systems/items/artifact-list.ts:52` | Name, kind and material must all agree. |
| 8 | An artifact won on a raid was left out, without a word, when some other thing at home happened to bear its name. | `src/systems/sorties/loot.ts:53` | It is laid down with the rest. |
| 9 | A beast of the night with no ground left to rise on (built over, flooded) stayed under the hall for ever, and no other great beast could come. | `src/systems/threats/beast-nights.ts:136` | It is gone when its days are over. |
| 10 | A hunt that was given up was given up again at the next hunter's first step, for days. Nobody hunted. | `src/systems/jobs/steps.ts:477` | It is taken up anew. |
| 11 | A wall ordered where a caravan's mule stood held its builder beside it for days, until the merchants left. | `src/systems/buildings/build.ts:1187`, `jobs/steps.ts:234` | After two hours he goes to other work, and the Jobs panel says that somebody stands there. |
| 12 | A lingering ghost that moves a mug off a table did it with the same mug every night, wherever it had gone since: out of the merchants' goods too, so that a mug the hall had sold lay in two places. The table counted it as its own all the while and never got another. Found by the five years of raids (hall `three-years-p2-6`). | `src/systems/dwarves/habits.ts:135` | The table lets go of it and wants another. Old saves come right by themselves. |
| 13 | A rockgnaw that slipped its chain with loot in its jaws took it into the rock. Nobody was told, and the hall counted the thing as its own for ever. | `src/systems/threats/breakers.ts:1231` | The loot lies where the beast went in. |
| 14 | A foe or a beast that was after a dwarf as he stepped off the map to go raiding kept him for its quarry until he was home. One of the Hollow stood at the map's edge for all that time. | `src/systems/combat/index.ts:707` | It lets go of him and looks for the next. |
| 15 | An artifact in a bin that was given or sold was told of only as the caravan left, always as sold; bought back, it was not the hall's again. | `src/systems/trade/index.ts:561` | Told when the bin changes hands, as what it was. |
| 16 | An artifact sold to merchants who were then killed lay in the hall on no list. | `src/systems/items/api.ts:1266` | It is on the list, as lying there, and the hall's again when somebody takes it up. |
| 17 | A beast of the night stayed one night too many when the season turned during its visit. | `src/systems/threats/beast-nights.ts:96` | It goes on its last morning. |
| 18 | The name a master had in mind could be given to another artifact before his was made. | `src/systems/dwarves/index.ts:560` | The name is kept for him. |

The nineteenth is the bench of row 5, which was a fault of its own.

The specs 09, 10, 11, 13, 14, 16, 18, 20 and 27 now say what was mended, where they had been silent.

## Halls by chance

`test/unit/threats/things-fuzz.ts` draws a hall and plays it. Masters have ideas and are drafted, wounded, starved, shut in, sent raiding or killed; their benches are taken apart. Artifacts are worn, dumped, melted, sold, stolen and carried on raids. Every kind of party and great beast comes, and beasts are caged and killed. Walls are dug, breached and built. Every day it checks:

- everything exists once, and nothing is gone without an event;
- nobody and no job is stuck, and nobody stands in a wall;
- nothing names what is gone;
- a save is the game, and every seventh day the two are played on side by side for a day.

A short run of it (one hall, six days) is a unit test, `things-by-chance.test.ts`. The long one is `test/perf/t_review_things_probe.test.ts`.

76 halls of 80 days each were played on Actions as the mends came in. In the first 64 there were 577 visits of great beasts, 1,380 raids that ended, 988 ideas, 63 artifacts gained by taking them up, 26 looted or stolen.

| Run | Halls | Code | With a finding |
|---|---|---|---|
| 51952970726 | 1–16 | before the mends | 14 |
| 51954892883 | 21–36 | 48039610f | 2 (rows 11 and 16) |
| 51959009994 | 41–56 | f78c0c631 | 2 (row 4; and three mistakes of the script or its checks, put right) |
| 51963133583 | 61–76 | dc5ac7f65 | 1 (row 13) |
| 51965408597 | 24, 29, 41, 42, 61 again | 4c3cc7d20 | 1 (row 1) |
| 51967563179 | 42 again, 81–92 | b0b036ef4 | none |

The hall of the five years of raids where the siege stuck (`safe:p2-6@0`) was played again: at f78c0c631 (run 51959018274) the siege leaves, and its one finding was the mug of row 12. At 4c3cc7d20 (run 51965438143) nothing is found in it.

## What was decided

- **Going back over a wall needs no ladder.** Raiders help one another over, at the ladder's pace. The other way was to let them starve or be cut down inside; but then pushing one ladder down would win a siege.
- **The check "a party is active over ten days"** (`test/scenarios/invariants.ts`) now adds the days the breakers' work has held the siege. The rules allow five days, three more for breakers at work, and two to go home.
- **Who is taken out of his squad while a raid gathers stays at home.** The other way was to refuse the order until the raid has left.
- **An idea keeps its usual time while the master is away,** and none is added for the road. Whoever is held captive for a season has lost it by then.

## Filed, not mended

- [Raiders who are locked in vanish with the loot](../../docs/archive/tasks/T-1751-raiders-locked-in-vanish-with-the-loot.md): the general case of fault 2, with no ladder in it. It wants a rule.
- [A beast warned of never comes](../../docs/archive/tasks/T-1750-a-beast-warned-of-never-comes.md), when no edge of the map has a way in. Nobody is told.
- [A save goes on naming those who left](../../docs/archive/tasks/T-1752-saves-name-those-who-left.md): some thousands of dead entries after years. No player meets it.

## What was not checked

- **Works finished by a master** were rare: five in 5,120 days, for benches and materials seldom came together. That road rests on its own tests.
- **Saves of real play-tests** were not played on; only the script's own and that of the siege.
- **The cavern's monsters and the Deep** were read, but the script digs no cavern and wakes no Deep.
- **Things fetched from old halls and vaults** take names without asking the hall's list. Two things may share a name; since mends 7 and 8 that does no harm.
- **Sieges that fight on for more than three days** at a gate came up in two halls of the first run. That is the ground of T-1727 and was left alone.
- **How it all looks** on the screen. No line was read in the running game.
