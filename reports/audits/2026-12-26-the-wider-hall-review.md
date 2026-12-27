# Trade, farms, animals and the hall's people, read as a whole

**Date:** 2026-12-26 · **Branch:** t-review-world · **Base:** t-batch-next 8a254fb92, later fcd54707c · **Spec:** [07](../../docs/02-systems/07-plants-and-farming.md), [08](../../docs/02-systems/08-animals-and-domestication.md), [10](../../docs/02-systems/10-dwarves.md), [15](../../docs/02-systems/15-happiness-and-morale.md), [19](../../docs/02-systems/19-defense-and-traps.md), [20](../../docs/02-systems/20-trade-and-caravans.md)

Three reviews this week read raids, things and monsters, and daily life. This is the fourth: caravans and the peoples who send them, plots and seasons, beasts, and what dwarves are to one another. It is one reading of the code against its spec, and a script that plays halls by chance through the seasons.

## Summary

- **Twenty-seven faults were found and mended**, each with a test that fails without the mend.
- **One stopped the game:** an egg that hatched or rotted under the hands of the dwarf who came to fetch it.
- **Most of the others are about whose a creature is.** A goblin bought back in his cage became one of the hall's. A merchant's bull was a father in the hall's herd. A merchant's cat adopted a dwarf and went home with the caravan.
- **A beast the player had spared could be slaughtered.** Taking the mark off did not take the butcher off.
- **Two switches were painted on.** Butcher and Haul Refuse, in the Orders panel, had never been wired to anything.
- **Cages were the weakest place.** What a caught thief had stolen was gone for good. A creature vanished with its cage in a fire. A cage whose creature had died was never empty again.
- **The pale hart, of which there is one, could run off the map** when a dwarf frightened it near the edge. Nobody was told.
- **Farms, feasts, titles, friendships, families and mourning were sound.** What was found there is small.
- **Saves held, but for one small thing.** Every day of every hall was saved, loaded and compared, and every ninth day was played on side by side. They parted once in the game as it was, over one goblin's path, and again over a mend of this review, which was put right.

## Faults, in the order a player would mind them

Lines are those of the finished branch.

| # | What the player met | Where | Mended |
|---|---|---|---|
| 1 | The game stopped with an error. A dwarf had come for an egg, and it hatched, rotted or burnt before he had it in his hands. | `src/systems/animals/producer.ts:410` | He goes away empty-handed. |
| 2 | A beast spared from the butcher was slaughtered all the same if it stood by his bench. If it did not, he went and waited for it, again and again, for as long as it lived. One sold with the mark on took it along. | `src/systems/animals/index.ts:1135` | The mark off, the job is off. |
| 3 | A goblin, a bandit or a wolf sold in its cage and bought back, or left by a caravan that was lost, was one of the hall's from then on: no soldier touched it, and let out it walked about among the dwarves. So was a yak of the wild herds. | `src/systems/trade/index.ts:1260` | It is what it was, wild or an enemy. A tame beast is the hall's. |
| 4 | Two of the six standing orders in the Orders panel, Butcher and Haul Refuse, did nothing. On or off, every body was cut up and every bone carried. | `src/systems/foraging/index.ts:336`, `items/hauling.ts:1078` | Off is off. On again, what lies is seen to. |
| 5 | A thief, a raider or a hyena caught in a cage trap kept what it was carrying off, for ever. A dead dwarf it was dragging away could never be buried. | `src/systems/threats/index.ts:1104`, `animals/index.ts:1889` | It lies on the trap. |
| 6 | A creature whose cage burnt was gone with it: a goblin, a war dog in its crate, a cow bought that morning. | `src/systems/items/api.ts:1240` | It is let out where the cage lay. |
| 7 | The pale hart left the map for good, untold, when it was frightened with the edge in sight. | `src/systems/animals/brain.ts:984` | It runs, and stays. One saved on its way out turns back. |
| 8 | A Hillfolk caravan that took caught bandits home did so without a word, tore down a cage the hall had built to do it, and offered them for sale on its way. | `src/systems/trade/index.ts:959` | The log says it, the built cage stays, and they are not for sale. |
| 9 | Merchants' beasts mated with the hall's, had young in the yard, and were counted in the hall's breeding limits, so that its own had none. | `src/systems/animals/index.ts:1371` | They are their own people's. |
| 10 | A cow in a cage as her time came lost her calf. | `src/systems/animals/index.ts:1337` | She bears it when she is out. |
| 11 | A merchant's cat, or one in a crate, adopted a dwarf. It left with the caravan and he mourned it. | `src/systems/animals/index.ts:1059` | Only the hall's own cats, at large, adopt. |
| 12 | A caravan that shut passes kept away did not come, and nobody said so. | `src/systems/trade/index.ts:1380` | "The passes are shut, and the … caravan could not get through." |
| 13 | Under a frostmarrow nothing grows in spring or autumn. Seed was sown all the same and lay there, and the plot's panel promised a day of harvest. | `src/systems/plants/growth.ts:122` | It is not sown, and the panel says why. |
| 14 | A harvest that was cancelled came straight back. One whose mark was taken off was still done. | `src/systems/plants/producer.ts:116` | Cancelled is cancelled. |
| 15 | A war dog whose master had died could never be slaughtered: "it goes with a dwarf". | `src/systems/animals/index.ts:2176` | One that goes with nobody may be. |
| 16 | The arms of a dead caravan guard, and arrows his fellows had shot, lay in the yard for ever. Nobody could take them. | `src/systems/trade/index.ts:1249` | They are the hall's when the caravan is gone. |
| 17 | A cage whose creature had died in it was never empty: it caught nothing, and could not be used. | `src/systems/animals/index.ts:1816` | It is empty. |
| 18 | In a desert, or by a forge, eggs in the nest box rotted before they could hatch. There were never chicks. | `src/systems/items/rot.ts:80` | An egg in its box keeps until its chick is due. |
| 19 | A thief who took a cage with a beast in it left the beast nowhere. It counted among the wild ones for ever, and kept others of its kind from coming. | `src/systems/items/api.ts:1241` | It is gone with him. |
| 20 | A deer that was caught in a cage was hunted all the same. The job stood in the list for months. | `src/systems/jobs/steps.ts:362`, `foraging/index.ts:201` | The hunt is off. |
| 21 | A ripe crop with a statue put down on it stood under it for ever, and its harvest was listed as out of reach. | `src/systems/plants/index.ts:375` | The crop is gone, and its harvest with it. |
| 22 | The weekly line about the dead read "Alva Boarhelm stands near  these nights, and waits." The dwarf she had stood by had died that night. | `src/systems/dwarves/second-act.ts:88` | She is told of as still here. Her page says the same. |
| 23 | The geese's alarm read "they have seen {target}" when the beast was killed in the moment they saw it. | `src/ui/habits.ts:45`, `animals/signal.ts:95` | It is named. |
| 24 | A plot under ash said its tiles were "empty", and nothing was sown on them. | `src/ui/panels/zones.ts:892` | They are counted apart, with the days the ash lies. |
| 25 | Mead made nobody happy. Wine and bellwine did. | `src/systems/morale/thoughts.ts:140` | It is a fine drink. |
| 26 | The rules took the hall's orders for merchants' beasts: slaughter, pasture, a name. | `src/systems/animals/index.ts:2158` | Refused. The panels never offered it. |
| 27 | After a load, a creature in chase could take another path than it would have without. Its quarry had stepped away and back, and the save forgot the path asked for meanwhile. | `src/core/movement.ts:157` | The save keeps it. The review of the screens found the same on the same day; the mend in the branch is that one. |

The specs 06, 07, 08, 09, 10, 11, 15, 18, 19, 20 and 22 now say what was mended, where they had been silent. One event is new, `BanditsHandedOver`.

## Halls by chance

A new script, `test/unit/seasons/wider-fuzz.ts`, plays a small hall dug by hand, in a biome, a season and a temper of its own. Each day it gives three to eight orders by chance: crops, plots and fertilizer; beasts named, penned, sold, trained, marked and spared; caravans met, offered to and turned down; feasts, titles, rooms, weddings, coffins, carvings; caged creatures, weather and fire. It answers what the hall asks, and settles newcomers when too many have died. Each day it looks for what must never be: a beast or a title that belongs to nobody, a friend who is no friend back, a cage and its creature that disagree, a line with a gap in it, and the general checks of the scenarios. It saves and loads every day. What only lasts too long it notes, to be read.

`test/unit/seasons/seasons-by-chance.test.ts` plays six days of it in the ordinary tests. `test/perf/t_review_world_probe.test.ts` is the long one, for Actions.

| Run | Halls and days | Code | What it found |
|---|---|---|---|
| 52019996825 | 24 of 120 | e368bd68b, before any mend | Much that was the script's own mistake, and rows 3, 6, 11, 16 and 17. |
| 52024601331 | 24 of 168, 6 of 336 | 89377c264 | The stolen cage and the blank name. |
| 52029558169 | 40 of 168, 6 of 336, 2 of 560 | 8d266df64 | The butcher's mark on a sold beast, the wild cat bought back, the save of a chase. |
| 52034895020 | 32 of 168, 9 of 336, 2 of 560 | 3fda7bdaf and the mend of the marks | The spared beast, the crop under a statue, the geese's gap. |
| 52040292027 | 32 of 168, 9 of 336, 2 of 560 | 7dc05dc1f, the mends but for the switches | No fault. |
| 52043741009 | 32 of 168, 6 of 336, 2 of 560, 3 of 336 left to themselves | 881e5e35c, with the switches | With Haul Refuse off, refuse was still carried when its turn at a full stockpile came, and a load changed what lay by. Work given back stayed on the list. All of it was in the new mend, and is mended. |
| 52049600993 | 32 of 168, 9 of 336, 2 of 560 | f43f356e8 | No fault, with the halls that had failed among them. |
| 52055963102 | 16 of 168, 6 of 336 | ba260b0aa, with the guests and the far shore | No fault. 52 guests came, and 52 went. |

**Real halls.** One late save each of play-tests 41, 45, 48, 53 and 56 was loaded and played on for two days beside a copy that was saved and loaded, with both switches off for a day and on for a day. None parted, and none showed a fault. One of play-test 51 was played so for one day only: it is too slow (below).

## What was decided

- **Who is caught in a cage trap drops what he has stolen** on the trap's tile. The other way was to keep it in the cage with him and give it back when he is sold or let go. What is his own does go into the cage.
- **A caged captive let loose by a fire is loose.** A goblin freed by a burning cage is a goblin in the hall. The fire is told, and he is seen like any other; there is no line that says it was he.
- **What a caravan leaves behind when it has gone is the hall's,** as the goods of a lost caravan always were.
- **A stay at the depot still waits while raiders are on the map.** In a hall without a soldier, with new settlers sent to it again and again, two bandits fought on for two months and a caravan stood at the depot as long. No hall that is played does that.
- **With Butcher off, a slaughtered beast is not cut up either.** The switch says every body, and there is no other order for one. A hunter still cuts up a quarry too big to carry. With Haul Refuse off, what is marked for the dump goes, and so do the dead to their graves.

## Seen, not mended

- **Goslings hatch whether or not the pastures can feed them.** A cow's calf waits for room; a goose's egg does not. It is a matter of balance, so it was left.
- **A pale hart that had left an old hall** does not come back, and what caught thieves kept in old halls stays with them until they are let out.
- **A dwarf behind a shut door hides from a wild beast for as long as it is there.** One hid from a sleeping bear for three days, but for meals and sleep. The spec wants it so (10). A beast that sleeps could be let be; that is for the owner to say.
- **A hall that shelters plays slowly.** The save of play-test 51 takes over a tenth of a second a tick, before this review as after it. Nearly all of that is one question, asked for every dwarf on every tick: is there work for him indoors? [T-NEW](../../docs/archive/tasks/T-1796-a-sheltering-hall-is-slow.md).
- **`came_of_age` reaches nobody.** The spec says so and why (T-1418).

## What was not checked

- **The workshops' own work** (brewing, cooking) was read only from the kitchen's side: the review of daily life read the benches.
- **Raids sent out, and the news they bring,** belong to the review of raids.
- **How it looks.** The words were read in the tests, not in the running game.
- **There is no justice to read.** The game has quarrels, grudges and sulks; it has no crimes, no guards and no punishment, and the specs promise none.
