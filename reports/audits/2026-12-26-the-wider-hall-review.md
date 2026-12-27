# Trade, farms, animals and the hall's people, read as a whole

**Date:** 2026-12-26 · **Branch:** t-review-world · **Base:** t-batch-next 8a254fb92, later fcd54707c · **Spec:** [07](../../docs/02-systems/07-plants-and-farming.md), [08](../../docs/02-systems/08-animals-and-domestication.md), [10](../../docs/02-systems/10-dwarves.md), [15](../../docs/02-systems/15-happiness-and-morale.md), [19](../../docs/02-systems/19-defense-and-traps.md), [20](../../docs/02-systems/20-trade-and-caravans.md)

Three reviews this week read raids, things and monsters, and daily life. This is the fourth: caravans and the peoples who send them, plots and seasons, beasts, and what dwarves are to one another. It is one reading of the code against its spec, and a script that plays halls by chance through the seasons.

## Summary

- **Twenty-two faults were found and mended**, each with a test that fails without the mend.
- **One stopped the game:** an egg that hatched or rotted under the hands of the dwarf who came to fetch it.
- **Most of the others are about whose a creature is.** A goblin bought back in his cage became one of the hall's. A merchant's bull was a father in the hall's herd. A merchant's cat adopted a dwarf and went home with the caravan.
- **Cages were the weakest place.** What a caught thief had stolen was gone for good. A creature vanished with its cage in a fire. A cage whose creature had died was never empty again.
- **The pale hart, of which there is one, could run off the map** when a dwarf frightened it near the edge. Nobody was told.
- **Farms, feasts, titles, friendships, families and mourning were sound.** What was found there is small.
- **Saves held.** Every day of every hall was saved, loaded and compared, and some days were played on side by side. The two never differed.

## Faults, in the order a player would mind them

Lines are those of the finished branch.

| # | What the player met | Where | Mended |
|---|---|---|---|
| 1 | The game stopped with an error. A dwarf had come for an egg, and it hatched, rotted or burnt before he had it in his hands. | `src/systems/animals/producer.ts:410` | He goes away empty-handed. |
| 2 | A goblin, a bandit or a wolf sold in its cage and bought back, or left by a caravan that was lost, was one of the hall's from then on: no soldier touched it, and let out it walked about among the dwarves. | `src/systems/trade/index.ts:1260` | It is what it was. A tame beast is the hall's. |
| 3 | A thief, a raider or a hyena caught in a cage trap kept what it was carrying off, for ever. A dead dwarf it was dragging away could never be buried. | `src/systems/threats/index.ts:1077`, `animals/index.ts:1853` | It lies on the trap. |
| 4 | A creature whose cage burnt was gone with it: a goblin, a war dog in its crate, a cow bought that morning. | `src/systems/items/api.ts:1240` | It is let out where the cage lay. |
| 5 | The pale hart left the map for good, untold, when it was frightened with the edge in sight. | `src/systems/animals/brain.ts:984` | It runs, and stays. One saved on its way out turns back. |
| 6 | A Hillfolk caravan that took caught bandits home did so without a word, tore down a cage the hall had built to do it, and offered them for sale on its way. | `src/systems/trade/index.ts:959` | The log says it, the built cage stays, and they are not for sale. |
| 7 | Merchants' beasts mated with the hall's, had young in the yard, and were counted in the hall's breeding limits, so that its own had none. | `src/systems/animals/index.ts:1351` | They are their own people's. |
| 8 | A cow in a cage as her time came lost her calf. | `src/systems/animals/index.ts:1317` | She bears it when she is out. |
| 9 | A merchant's cat, or one in a crate, adopted a dwarf. It left with the caravan and he mourned it. | `src/systems/animals/index.ts:1052` | Only the hall's own cats, at large, adopt. |
| 10 | A caravan that shut passes kept away did not come, and nobody said so. | `src/systems/trade/index.ts:1380` | "The passes are shut, and the … caravan could not get through." |
| 11 | Under a frostmarrow nothing grows in spring or autumn. Seed was sown all the same and lay there, and the plot's panel promised a day of harvest. | `src/systems/plants/growth.ts:122` | It is not sown, and the panel says why. |
| 12 | A harvest that was cancelled came straight back. One whose mark was taken off was still done. | `src/systems/plants/producer.ts:116` | Cancelled is cancelled. |
| 13 | A war dog whose master had died could never be slaughtered: "it goes with a dwarf". | `src/systems/animals/index.ts:2140` | One that goes with nobody may be. |
| 14 | The arms of a dead caravan guard, and arrows his fellows had shot, lay in the yard for ever. Nobody could take them. | `src/systems/trade/index.ts:1249` | They are the hall's when the caravan is gone. |
| 15 | A cage whose creature had died in it was never empty: it caught nothing, and could not be used. | `src/systems/animals/index.ts:1780` | It is empty. |
| 16 | In a desert, or by a forge, eggs in the nest box rotted before they could hatch. There were never chicks. | `src/systems/items/rot.ts:80` | An egg in its box keeps until its chick is due. |
| 17 | A thief who took a cage with a beast in it left the beast nowhere. It counted among the wild ones for ever, and kept others of its kind from coming. | `src/systems/items/api.ts:1241` | It is gone with him. |
| 18 | A deer that was caught in a cage was hunted all the same. The job stood in the list for months. | `src/systems/jobs/steps.ts:362`, `foraging/index.ts:199` | The hunt is off. |
| 19 | The weekly line about the dead read "Alva Boarhelm stands near  these nights, and waits." The dwarf she had stood by had died that night. | `src/systems/dwarves/second-act.ts:88` | She is told of as still here. Her page says the same. |
| 20 | A plot under ash said its tiles were "empty", and nothing was sown on them. | `src/ui/panels/zones.ts:869` | They are counted apart, with the days the ash lies. |
| 21 | Mead made nobody happy. Wine and bellwine did. | `src/systems/morale/thoughts.ts:140` | It is a fine drink. |
| 22 | The rules took the hall's orders for merchants' beasts: slaughter, pasture, a name. | `src/systems/animals/index.ts:2122` | Refused. The panels never offered it. |

The specs 06, 07, 08, 09, 10, 15, 18, 19 and 20 now say what was mended, where they had been silent. One event is new, `BanditsHandedOver`.

## Halls by chance

RUNS

## What was decided

- **Who is caught in a cage trap drops what he has stolen** on the trap's tile. The other way was to keep it in the cage with him and give it back when he is sold or let go. What is his own does go into the cage.
- **A caged captive let loose by a fire is loose.** A goblin freed by a burning cage is a goblin in the hall. The fire is told, and he is seen like any other; there is no line that says it was he.
- **What a caravan leaves behind when it has gone is the hall's,** as the goods of a lost caravan always were.
- **A stay at the depot still waits while raiders are on the map.** In a hall without a soldier, with new settlers sent to it again and again, two bandits fought on for two months and a caravan stood at the depot as long. No hall that is played does that.

## Seen, not mended

- **Goslings hatch whether or not the pastures can feed them.** A cow's calf waits for room; a goose's egg does not. It is a matter of balance, so it was left.
- **A pale hart that had left an old hall** does not come back, and what caught thieves kept in old halls stays with them until they are let out.
- **`came_of_age` reaches nobody.** The spec says so and why (T-1418).

## What was not checked

- **The workshops' own work** (brewing, cooking) was read only from the kitchen's side: the review of daily life read the benches.
- **Raids sent out, and the news they bring,** belong to the review of raids.
- **Saves of real play-tests** were not played on.
- **How it looks.** The words were read in the tests, not in the running game.
- **There is no justice to read.** The game has quarrels, grudges and sulks; it has no crimes, no guards and no punishment, and the specs promise none.
