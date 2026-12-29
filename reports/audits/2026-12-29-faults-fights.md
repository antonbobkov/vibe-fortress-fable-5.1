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
