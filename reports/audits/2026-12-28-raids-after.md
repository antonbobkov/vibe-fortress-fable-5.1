# Raids after: what T-1840 left unchecked, 2026-12-28

Large raids leave since T-1840. This follows raids from the order to ten days after they are home, in played halls (play-tests 57, 58 and 61), with `test/perf/raid_after_probe.test.ts`.

## In short

- **Raids go out, come home and leave nothing behind** in the hall. A game loaded at any stage goes on as the one played on.
- **The odds on the page are honest**, for the iron boar too.
- **Four faults mended.** Two are older than raids and touch every hall: a healed dwarf kept the pain of its last wound for good, and the stump of a lost limb never healed.
- **A hall that has sent all its soldiers away is told of a raid a day ahead**, and lives if it takes shelter. If the player does nothing, everybody at home dies.

## 1. Saves

Saved to a file, loaded, and compared with the game played on, every 100 ticks to the end of the run (6 to 20 days).

| Raid | Loaded at | Result |
|---|---|---|
| One squad to an old hall, nobody hurt | gathering, leaving, at the edge, the fight, the road, half a day from home, back at the gate | the same |
| One squad, 5 days, to bandits: a runner, one dead | the same, the runner home, the day after | the same |
| One squad to the iron boar: two dead, four in bed | the same but the runner, the day after | the same |
| Goblins in the hall's valley when they are due, so that they wait in the hills | the same as the first, in the hills, the day after | the same |

Not tried: a raid with prisoners, and one from which nobody comes home.

## 2. A small hall

Halls of 23 and 22 sent one squad and a medic, for 2 and 5 days. Both left within a day of the order. At home food, drink and mood held, and the work went on. In the second, two at home died to beasts of the cavern, which has nothing to do with the raid.

## 3. The ten days after

- **The wounded:** four badly hurt dwarves (three to five wounds each) were in bed within half a day, were fed, and had their bones set. All four were back on duty within 24 days, one of them short of a limb.
- **The loot** lies at the depot, free to use. It is hauled in when a stockpile has room for it; in one hall all were full, and a thief took four gold bars from the heap.
- **The squads** go back to training and their own needs.
- **Left over:** nothing. No reserved goods, no stuck order, nobody counted as away.

## 4. A threat to the hall

| When | What happens |
|---|---|
| While they gather, or walk to the edge | the warning, a day before the raid, calls it off, and everybody goes back to their work |
| On the road | the warning says who is away and when they are due. They do not turn back |
| The hall of 16 at home does nothing | all 16 die. The squad comes home on time to an empty hall |
| It takes shelter ([m] [3]) | nobody dies. The goblins wreck the depot and the crops, steal nine barrels and leave after two days |

The send screen says beforehand that no soldier stays and that raiders may come.

## 5. The odds

48 tries on the page, against 48 other fights of the party as it left. "Gone" is dead or lost, on average.

| Party and place | Page: won, gone | Fights: won, gone | It went |
|---|---|---|---|
| The Hearthguard (7), iron boar | 0, 3.3 | 1, 2.8 | turned back, 2 gone |
| The Cold Bolts (7), iron boar | 0, 2.9 | 0, 2.1 | turned back, 3 gone |
| The same, four days later | 0, 3.3 | 0, 3.3 | turned back, 4 gone |
| Both squads (13), iron boar | 28, 1.4 | 30, 1.5 | won, 0 gone |
| The same, four days later | 20, 2.9 | 17, 2.6 | turned back, 4 gone |
| The Hearthguard (7), the old root | 0, 2.2 | 0, 2.7 | turned back, 1 gone |
| Both squads (13), the old root | 3, 3.4 | 1, 3.2 | turned back, 1 gone |
| Both squads (13), a beasts' cave | 48, 1.4 | 46, 1.2 | won, 1 gone |
| One squad (7), goblin camp (24 tries) | 22, 0.8 | 22, 0.8 | won, 1 gone |

So the page tells it: two or three dead of seven is what it promises. What it does not do is ask. The second question comes only when nobody came home in a third of the tries, and a party that turns back with half its dwarves dead never counts. [T-1855](../../docs/archive/tasks/T-1855-ask-before-a-raid-that-cannot-win.md).

## Mended

| Fault | What a player saw | Test |
|---|---|---|
| The last wound closed, but its pain stayed until the next wound | dwarves in pain with nothing wrong with them, slower at work: 57 of 100 in one hall, mostly by a little, the worst 24 | `test/unit/health/healed-wounds.test.ts` |
| The cut at the stump of a lost limb never healed | in pain for life, and in bed for any scratch on top of it | the same file |
| "Active [v] wakes the squads" when a raid comes and every squad is away | advice that cannot be followed. Now: "No soldier is at home. The alert is Calm: [m] [3] sends the civilians to shelter." | `test/unit/sorties/t1802-away-warned.test.ts` |
| The runner told of wounds that a dwarf had when it left | false bad news | `test/unit/sorties/raids-after.test.ts` |

In a hall saved before this, the old pain goes with the dwarf's next wound.

The rule that a threat calls a raid off had a test for the muster only. It now has them for the walk to the edge, and for goblins already on the map.
