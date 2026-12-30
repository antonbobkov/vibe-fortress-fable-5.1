# T-1871 — Raiders who wait at a locked door do not notice when the hall opens it

**Closed:** 2026-12-29.

**Source:** [play-test 64](../../../reports/audits/2026-12-29-playtest-64.md) · **Kind:** fault that makes a raid easier than it should be · **Severity:** medium · **Size:** S, and a paired sweep · **Needs:** the sweep, then the owner's word if raids get clearly harder · **Status:** done

A horde of 34 stood before the hall with its doors locked (alert Hearth). The player lowered the alert to Calm, and both gate doors ("Lock on alert") stood open. For the rest of the raid nobody came in. Four hours after the doors opened the log said: "The goblins find no way in and turn on what stands outside."

**Shown on the save** (`out/t-playtest-64-saves/s40-horde2-4.deepholm`, Summer 14 of Year 5, played on without a browser, alert set to Calm at tick 100):

| Ticks on | As it is | With `walkUnreachable` cleared by hand at tick 105 |
|---|---|---|
| 100 | waits, no way in (the doors are locked) | the same |
| 200 | waits; a walker's way from their captain to the hall is open | walks to the hearth |
| 300 to 700 | waits | fights in the hall |
| 1,000 | goes home | goes home (since 800) |

**Why.** A party whose own walk to its goal has failed keeps `Party.walkUnreachable`. While that stands, neither its loiter (`threats/ai.ts`, `case 'loiter'`) nor a change of the map (`threats/index.ts`, `TilesChanged`) makes it look for the way again. Only a line that gives clears it: a door or wall broken, a lock picked, a tunnel through, a charge gone off (`lineBroken`), or a fight. A door the hall itself unlocks is not among them. 18 § Party AI, Loiter says the same, so the text has to change too.

**Way to mend it:** a door, hatch, gate or bridge that the hall opens or unlocks (the alert lowered, the mode changed) counts as a line that gives: every party asks for its way again. The clock of its stay should go on, as it does after a picked lock, so that opening and shutting a door buys no new stay.

**Watch for:** the scripted halls lower the alert too. Measure a pair of sweeps before it goes in.

**Check:** a unit test with a party that waits at a locked door after its walk has failed: the door is unlocked, and it comes in. The save above.

## The rule and the plan of its measurement

Written on 2026-12-29, before the first run.

**The rule.** A door, a hatch or a floodgate opened or unlocked by hand or by a lever, the alert's locks taken off with Calm, and a bridge let down count as a line that gives: every party on the map forgets its failed walk and asks for its way again. Nothing was broken, so the hall's roofed rooms do not become "the hall's" for wrecking. A party that comes on through such a door keeps the clock of the wait it leaves. A door, a hatch or a wall that the hall takes down altogether is not among them (as before).

**The tool** is T-1858's replay, on the branch `t-open-door-measure` as `test/perf/t1871_door_replay.test.ts`: a raid, a siege or an ambush is fought again from the save of the tick it arrives, with the rule and without, with the same moves of combat's chance.

**The states** are T-1858's 340: 179 raids and sieges of twelve halls of nine years, and 161 raids, sieges and ambushes of twelve halls of five years, together on `t-open-door-states`. None is left out and none is added; a job that fails is run again.

**What the script's alerts mean.** In its own games the script keeps the Hearth alert up as long as a raid, a siege or an ambush is on the map (it lowers it in one only when every dwarf is shut outside). So it nearly never opens a door to raiders who wait, and a sweep would show next to nothing whatever the rule does. In a replay its commands come at their old times, so the all-clear can come while the raiders still stand there. That is why there are two ways of playing:

- *As the script did*: all its commands at their old times, the all-clear too. Four fights a state and arm. It stands for a hall that shuts its doors and opens them at an ordinary time.
- *Opened too early*: the script's orders to its squads, but its all-clear waits until the party has gone; and the alert is lowered to Calm once, when the party has waited shut out for four hours (200 ticks). An hour (50 ticks) after the party has found its way and comes on, the alert is Hearth again, as a player would do who sees them come. Four fights a state and arm. It stands for the slip of play-test 64, made in every raid: the worst case, not the usual one.

A fight in which no party would have noticed anything is the same with the rule and without, and is played once.

**The numbers that decide:** all of the hall who die, with the rule less without it, a party; its interval is the middle 95 % of 10,000 draws of whole halls. And the bad days: fights that cost ten or more. The rule goes in if

1. *as the script did*: the upper end of the interval is below +0.2 (one more death in five parties), and the bad days rise by no more than 1 in 100 fights;
2. *opened too early*: the upper end is below +1.0 (one more death for each time the player opens the door too early), the bad days rise by no more than 3 in 100 fights, and fights that cost half the hall or more by no more than 1 in 100;
3. on the save `s40-horde2-4` the raiders come in at the open door.

Else it stays out of `t-open-door`, on a branch of its own, for the owner to pick.

Given apart, and deciding nothing: ambushes, raids and sieges; soldiers and others; how often the rule acts; the worst single fight; foes killed.

**The keg** (the play-test's question, mending nothing): from the fights without the rule, how many parties bring a powder crew, how often the keg goes off at the door, by a fire or by a hand's slip, and how many of its own party stand before and after. Undone by its keg: a blast not at its face that takes half or more of those who stood.

**An addition, written after the first run was read and before the second.** By the numbers above the rule goes in. But it changes a fight only where the party's walk had failed, in 59 of the 1,360 fights opened too early, so the averages say little of those; and in them Hearth is up again an hour after the party comes on, which is the player who sees it. The player who leaves the hall at Calm was not measured. So the 27 states in which a walk failed (chosen from the fights without the rule alone) are played a third way, *left at Calm*: as opened too early, and no alert again until the party has gone. Eight fights a state and arm. Counted over all 340 states, those where the rule has nothing to do as no change, the limits are those of number 2: the upper end below +1.0 a party, and bad days up by no more than 3 in 100 fights. Past either, the rule leaves the branch after all. The same run plays 16 states in which no party could notice anything with the rule and without, to show that the fights are the same (the first run was to do so and did not), and writes down which fire sets off a carried keg.

## What came out (2026-12-29)

**The rule goes in.** It meets each number above. Runs 52650622057 (5,440 fights, 340 states, none failed) and 52661899073 (the addition). Deaths are a party, the rule against without it, with the 95 % interval by whole halls:

| Way | Dead | Change | Ten or more dead | Half the hall |
|---|---|---|---|---|
| As the script did, 1,360 fights each | 0.66 to 0.64 | -0.02 (-0.08 to +0.00) | 13 to 11 | 4 to 4 |
| Opened too early, 1,360 | 4.01 to 3.98 | -0.03 (-0.07 to -0.00) | 160 to 155 | 138 to 132 |
| Left at Calm, counted over all 340 states | | +0.04 (-0.11 to +0.18) | +0.1 in 100 (-0.7 to +0.7) | |

The save `s40-horde2-4`, Calm at its 100th tick: with the rule all 34 are in the hall 300 ticks later; without it they stand at the open door until they go home.

**It seldom has anything to do.** Most parties that wait shut out noticed an opened door before too. Only one whose walk had failed did not: 48 of the 1,360 fights played as the script did, 59 of those opened too early. The averages above are mostly of fights that the rule cannot change, and the small fall in deaths is no gain to count on.

**Where it acts it costs lives in an ambush.** The 27 states with a failed walk, left at Calm, 216 fights each:

| | Dead a fight | Change | Ten or more dead | Half the hall |
|---|---|---|---|---|
| All 27 | 9.8 to 10.3 | +0.6 (-1.2 to +2.6) | 61 to 63 | 39 to 47 |
| 12 ambushes, 96 fights | 9.4 to 12.7 | +3.3 (+1.4 to +6.0) | 23 to 34 | 21 to 29 |
| 15 raids and sieges, 120 fights | 10.1 to 8.5 | -1.6 (-3.7 to +0.0) | 38 to 29 | 18 to 18 |

An ambush that used to stand at the open door now comes in. A raid that had found its way in anyway now keeps the clock of its wait and leaves sooner. The parting into kinds was not among the numbers that decide, and it was looked at after the run. The worst single fight is 70 dead with the rule and without.

**What the script's alerts mean for this.** The first way says only that ordinary play does not change: the script gives its all-clear while a party is there in 152 of the 1,360 fights. A sweep of whole games would show nothing. The other two ways are slips made on purpose in every fight, not what a hall loses in a year.

**Not measured:** a door unlocked by hand or a bridge let down in a raid (the unit test alone); a year's play with the rule.

## The horde and its own keg

From the fights as the script did, without the rule: 628 fights of 157 raids and sieges with a powder crew, in 22 halls.

- A fire sets off the keg that its porter carries in 46 % (25 to 66 by halls); the charge tears open what it was meant for in 18 % (8 to 32); it goes off in the packer's hands in 4 %.
- The blast fells half of the horde or more, by its own keg away from the face, in 12 % (4 to 22).
- In the play-tests' logs: about 18 hordes with a powder crew, and a carried keg went off in two, both of play-test 64. Those two hordes fought again eight times each from their saves, with Hearth alone: none.

**What makes it so.** Powder goes off two tiles from any still, kitchen, forge, smelter or kiln, lit or not, and through a stair or a channel from the level above or below. The keg that went off was in the open every time, and in 56 of 71 fights one of those stood within a few tiles (for the other 15 the cause was not found). The scripted halls have their workshops by the way in, just where a horde waits shut out or passes, in a crowd about its porter; so the 46 % is a number of those halls, and a hall with its fires deep down will see it seldom. Nothing was changed.
