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

| What a player saw | What it was | Test |
|---|---|---|
| Now and then the game could not be saved at all, autosaves too, until the next tick | A far walk that started its search again on the very tick the search budget ran out held an endless number, and a save refuses those | `test/unit/far-walk.test.ts` |
| A caged newt, or a goat led along, was gone for good after a sneak that was found out, or when the one who led it died | The raid's fight forgot them when it turned from a sneak into a fight | `test/unit/sorties/t-hunt-fights.test.ts` |
| A goblin camp or hold that was taken, and manned again, had its arms and its hexer's wand listed twice, three times after the next raid, and its captain could hold two named things | What its people wore stayed on its list and was drawn anew with the new people | the same |
| In a volcano cave the party stood still for a third of its time and came home without the newts (4 of 1,200 caves) | A hole over the ramp closed the only way down to the pool | the same |
| A camp offered in the very place where a hall of one's own fell | The list of places did not leave that region to the old hall, as the document says | the same |
| A squad stood waiting for ever: its order was to kill a creature that sat in a cage | A kill order ended with a death only | `test/unit/combat/t-hunt-fights.test.ts` |
| A patrol walked back to its first point after a load | The point it was going to was not in the save | the same |
| A raider let out of his cage long after his raid stood beside it for good | One with no party left had no rule but to fight who came near. He goes home now, as one left behind does | `test/unit/threats/t-hunt-fights.test.ts` |
| A raider caught while his captain's truce held, and let out later, fought nobody and nobody fought him | The truce was never taken from him | the same |
| A carving of goblins running, on the day a captain went home by his word | The moment did not ask how the raid had ended | `test/unit/ui/t-hunt-fights-moments.test.ts` |

## Read and found sound

- **Our own raids**: all the rules (going, the road, the places and their kinds, the fight, holding a camp, prisoners and the held, loot, lacks, the port, the grudge and what it brings, the record, the tale), and the app's own fight with it. Of every kind of ground 400 were drawn, and each spot on them can be walked to.
- **Monsters and sieges**: being shut in, the siege's talk and aims, wrecking, ladders, frost, the answer to a camp taken, every great beast, the restless dead, the revenant, the barrow keeper, the far dead, the mist, the captain's artifact, caverns and keeping out of them, webs, the deep, the open hall.
- **Combat**: stair ends, orders and the queue, mustering, helping a comrade, standing by, going round, charging, cover, calling the squad, duels, bearers, wards, ammunition, rescue.
- **Wounds and healing, defense, the hall's moments**: what changed in the week.

## Suspected, and dropped

- A grudge kept against a place that was emptied between the theft and the leaving: it is only a line in a list, and harmless.
- What monsters remember of the ground is not cleared by a load: a game is always loaded into fresh systems.
- An old hall's staff comes home without its stone: the document says so.

## Small things left as they are

- A squad told to follow a dwarf who then leaves with a raid stands until he is back.
- A raider running for the edge alone aims at one tile of it; one of the flying beasts going home has no second way if a roof is built over it.
- A diagnosis waits for a Chief Medic who is on duty with a squad.
- `guestHeld` in combat's targets still has the name of the guests who are gone.

## Not got to

- The code that draws camps, ruins, barrows, lairs and steadings was not read line by line, only tried as above and fought on by chance.
- How the look of fights holds up (this was a hunt through the rules).

