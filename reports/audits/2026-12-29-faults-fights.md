# Faults in the week's fights, raids and monsters

A hunt through what changed in fights, sieges, monsters, wounds and the hall's own raids between 12-21 and 12-28 (since 5b59b533f). The other half of the week's code is in another report.

## What there was to look at

141 files, 25,600 lines added.

| Part | Files | Lines added | The largest |
|---|---|---|---|
| threats | 42 | 8,900 | index, beasts, siege, wreck, shut-in, ai, caverns, beast-aims, beast-air, risings |
| our own raids (sorties) | 34 | 6,900 | road, index, tale, grudge, places, rules, held |
| combat | 35 | 4,500 | equipment, index, squads, stair-end, bearer, melee, ranged |
| the raid's own small fight (app and core) | 11 | 3,900 | pocket-party, pocket, pocket-hold, pocket-film |
| health | 9 | 860 | tick, producer, wounds, depot-dressings |
| legend | 3 | 390 | moments, index |
| defense | 7 | 150 | retreat, fire-line |

## In what order, and why

1. **Raids of our own.** All new. People and things leave the map and are made anew when they come home, so a slip loses or doubles them. A fight there cannot be stopped by the player.
2. **Shut in, wrecking, ladders, the captain's call.** Long waits with saved clocks, orders a player answers, and many ends that meet each other.
3. **Great beasts, the restless dead, the barrow keeper, the revenant, the mist.** One visit at a time, names of the dead and of things kept in the save.
4. **Combat's new rules for soldiers** (stair ends, standing by, going round, charging, taking cover, calling the squad, helping a comrade). Each is an order that moves a dwarf; two at once may hold him for good.
5. **Bearers, kit and ammunition.** Things held by id after their owner is gone.
6. **Wounds, dressings, last stand.** Jobs that may never end.
7. **Moments and the legend, defense.** Small, and mostly told, not decided.

## What was found and mended

Each has a test that fails without the mend.

**Fifteen faults, ten of them of that week.** Five are older and came out because these places were looked at closely. The one that weighs most is the first: it came with the far deep on 12-27, and could make an autosave fail. Seven of the ten are in the raids of our own, which are all new. None crashed the game, and none moves a hall that does not meet it.

| What a player saw | What it was | Since | Test |
|---|---|---|---|
| Now and then the game could not be saved at all, autosaves too, until the next tick | A far walk that started its search again on the very tick the search budget ran out held an endless number, and a save refuses those | that week | `test/unit/far-walk.test.ts` |
| A caged newt, or a goat led along, was gone for good after a sneak that was found out, or when the one who led it died | The raid's fight forgot them when it turned from a sneak into a fight | that week | `test/unit/sorties/t-hunt-fights.test.ts` |
| A goblin camp or hold that was taken, and manned again, had its arms and its hexer's wand listed twice, three times after the next raid, and its captain could hold two named things | What its people wore stayed on its list and was drawn anew with the new people | that week | the same |
| In a volcano cave the party stood still for a third of its time and came home without the newts (4 of 1,200 caves) | A hole over the ramp closed the only way down to the pool | that week | the same |
| A camp offered in the very place where a hall of one's own fell | The list of places did not leave that region to the old hall, as the document says | that week | the same |
| A raider caught while his captain's truce held, and let out later, fought nobody and nobody fought him | The truce was never taken from him | that week | `test/unit/threats/t-hunt-fights.test.ts` |
| A camp with eight goblins standing in it counted as taken: its grudge was struck off, and word came that "8 of its dead lie there still" | The party had turned back, the goblins broke, those still on the ground turned round, and the last of them fell | that week | `test/unit/sorties/t-hunt-fights.test.ts` |
| At a camp truly taken, one to three of ours were left as captives of nobody | They fell last, when the others were off the ground already. The others fetch them now | that week | the same |
| A tale that did not say how many came home | With more to tell than it has lines, the last line was the one to go | that week | the same |
| A carving of goblins running, on the day a captain went home by his word | The moment did not ask how the raid had ended | that week | `test/unit/ui/t-hunt-fights-moments.test.ts` |
| A squad stood waiting for ever: its order was to kill a creature that sat in a cage | A kill order ended with a death only | older | `test/unit/combat/t-hunt-fights.test.ts` |
| A patrol walked back to its first point after a load | The point it was going to was not in the save | older | the same |
| A raider let out of his cage long after his raid stood beside it for good | One with no party left had no rule but to fight who came near. He goes home now, as one left behind does | older | `test/unit/threats/t-hunt-fights.test.ts` |
| "The cage trap has caught {a_species}." | The one caught died in the same moment, and the line had nobody to ask what he was | older | `test/unit/threats/t-hunt-fights.test.ts` |
| Nothing | A game that was saved and loaded listed its spider webs in another order than one that was not, once a web hung again where one had been gathered: our check that a save is the game took it for another game | older | the same |

## Read and found sound

- **Our own raids**: all the rules (going, the road, the places and their kinds, the fight, holding a camp, prisoners and the held, loot, lacks, the port, the grudge and what it brings, the record, the tale), and the app's own fight with it. Of every kind of ground 400 were drawn, and each spot on them can be walked to.
- **Monsters and sieges**: being shut in, the siege's talk and aims, wrecking, ladders, frost, the answer to a camp taken, every great beast, the restless dead, the revenant, the barrow keeper, the far dead, the mist, the captain's artifact, caverns and keeping out of them, webs, the deep, the open hall.
- **Combat**: stair ends, orders and the queue, mustering, helping a comrade, standing by, going round, charging, cover, calling the squad, duels, bearers, wards, ammunition, rescue.
- **Wounds and healing, defense, the hall's moments**: what changed in the week.

## Played by chance

| What | How much | What it found |
|---|---|---|
| Whole raids from a hall, with what comes to the hall meanwhile | 16 halls, 300 days each | nothing |
| Things in monsters' hands: thefts, graves, beasts, cages | 12 halls, 200 days each | nothing |
| Raids' fights alone, each played twice over | some 7,700 before the last mends, 6,060 new ones after | the two ends above (both together in about 1 fight of 550), and the tale; after the mends nothing |
| Fights at home: raids, calls, duels, monsters below, orders, doors, alerts, loads; in the last halls cages too | 190 halls, 40 or 60 days each, before the last mends; 51 new ones of 40 days after | the save that failed, the webs, the line of the catch; after the mends nothing |

Twice a soldier stood at one spot for two days with raiders near the hall. I take both for the rule that nobody is relieved, or goes to bed, while a raid is near. One was played again: he went to bed when the raid was over, and his patrol's next point seems to have been out of reach. The other did not come out the same when played again, so for him it is a reading of the scene and not proven.

## Suspected, and dropped

- A grudge kept against a place that was emptied between the theft and the leaving: it is only a line in a list, and harmless.
- What monsters remember of the ground is not cleared by a load: a game is always loaded into fresh systems.
- An old hall's staff comes home without its stone: the document says so.

## Small things left as they are

- A squad told to follow a dwarf who then leaves with a raid stands until he is back.
- A squad on patrol whose next point is behind a locked door stands where it is until the door opens, and does not turn back to the other point.
- A raider running for the edge alone aims at one tile of it; a flying beast under a new roof finds no other way out, and is gone after two days all the same.
- A diagnosis waits for a Chief Medic who is on duty with a squad.
- `guestHeld` in combat's targets still has the name of the guests who are gone.

## Not got to

- The code that draws camps, ruins, barrows, lairs and steadings was not read line by line, only tried as above and fought on by chance.
- How the look of fights holds up (this was a hunt through the rules).

