# T-1879 — In the first two years the traps and the door do it all

**Closed:** 2026-12-30.

**Source:** [play-test 65](../../../reports/audits/2026-12-29-playtest-65.md), finding 2 · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** the owner's word · **Status:** done: measured, and nothing recommended to change; the owner has the last word

Goldstair, peril 3. One corridor four tiles long: three stone-fall traps, a door that locks on alert, a cage trap in front. It cost four stones, a cage and a few mechanisms, built before Autumn of Year 1.

| What came | What the hall did | Cost |
|---|---|---|
| ambush of 5, Autumn 9 of Year 1 | door shut, squad called | none: 1 caged, 1 dead, 3 fled |
| raid of 11, Autumn 10 | door shut, 38 hours | the depot, a goat, a sheep, 12 berries and a goblin corpse |
| ambush of 5, Spring 11 of Year 2 | door shut, two squads called | none: 1 caged, 1 dead, 3 fled |
| raid of 16 with a picklock, Autumn 2 of Year 2 | door shut, 29 hours | the depot |
| ambush of 6, Autumn 13 of Year 2 | **nothing at all**: I missed the pause and ran on at Calm | none: 1 caged, 1 dead, 4 fled |

Four or ten soldiers were called each time but the last, and never struck a goblin: on Active they go at foes they see, and through a hill they see none. The picklock, who is meant to be the answer to a locked door, came three hours ahead of the other fifteen and walked into the cage trap that stood in front of it.

Play-test 64 found the same of great hordes at a narrow door in Years 4 and 5. T-1749 has the dull day behind the door. This one asks whether the first two years should be won by five traps.

**To measure first:** over the sweep's halls at peril 3, how many ambushes and raids of Years 1 and 2 end with no blow struck by a dwarf, and how many picklocks reach a door.

**Then, to choose from:** a picklock comes with the first of the band, not alone; a picklock sees a trap he has walked up to; an ambush whose first goblin is caged waits farther off instead of coming on one after another.

**Check:** `out/t-playtest-65-saves/`: `s10-au2` (a week before the first ambush), `s23-sp11-y2-ambush`, `s27-au2-y2-raid-picklock`, `s28-au13-y2-ambush3`.

## The plan of the measurement

Written on 2026-12-29, before the first run. Nothing in the game changes on `t-traps-measure`; the arms live on `t-traps-arms`, which is never merged.

**What the sweep cannot say.** The script of the sweep and of the long halls builds no trap at all. So neither the base sweep nor the 340 saved fights of T-1858 and T-1871 can answer this alone: they show a hall with doors and soldiers only. The table of the breakers also says that a picklock first comes in Spring of Year 2 at peril 4, in Autumn of Year 2 at peril 3, and later at perils 1 and 2.

**The halls.**

1. *Without traps:* the 57 saved fights of Years 1 and 2 (perils 1 to 3, 24 halls) on `t-open-door-states`, and the script's halls below, untouched.
2. *With a person's traps:* the script's halls `three-years-p1-1` to `p1-8` and `p2-1`, `p3-1`, `p4-1` to `-12`, two years long. From day 50 on, when the gate stands, a probe sets play-test 65's four traps before each of its two doors (a cage and three stone-falls), and sets a sprung one again each morning on which no armed party is about, as a player's mechanics do. Every ambush, raid and siege is saved on the tick it arrives.
3. *A person's halls:* the play-test saves of Years 1 and 2 at peril 1 and more (Goldstair, Deepgate, Runehearth, Frostdeep, Wolfgate, Craghearth, Thunderhome, Forgehold, Lanternmere), played on from the last save before each ambush, raid and siege, with their own traps and doors.

**The fights,** each from its save, with combat's chance moved on for each trial: six times in the script's halls, with the script's own orders; eight times in a person's, once with Hearth and every squad on Active (what the danger line says), once with no order at all.

- *Question 3:* as it is; no trap springs; the squads are disbanded; both.
- *Question 4, the arms:* `first`, the picklock follows his captain until the band waits at the door; `sees`, he springs no trap of the hall's; `waits`, an ambush of which a trap has caught or hit one goes 15 tiles off and waits there for somebody to come out; `nerve`, the simpler one: what a trap does to an ambush weighs half on its morale. `first` and `sees` are played only where a picklock comes, `waits` and `nerve` only in ambushes; elsewhere the fight is the same and counts as no change.
- *Whole halls:* two years without traps, with traps, with traps and `waits`, with traps and `nerve`; and `first` (with traps and without) and `sees` in the halls where a picklock came.

**What is counted.** A blow of a dwarf: any attack of one of the hall's dwarves on one of the party, hit or miss. A fight is decided by what felled, caged or drove off most of the party before it turned home (traps, dwarves, others); by the clock when it left with its nerve whole; by the hall's own loss when more than half of the hall died. Cost: dwarves dead, buildings and goods outside.

**The numbers that decide.** Every interval is the middle 95 % of 10,000 draws of whole halls.

1. *Is it so?* The first two years are won by the traps if, in the halls with traps, at least half of all ambushes and raids end without a blow of a dwarf, and without the traps more dwarves die (the interval above zero).
2. *Is a change worth it?* One is recommended only if, in the halls with traps,
   - fights without a blow fall by 10 in 100 or more, the interval below zero;
   - the dead rise by less than 0.2 a fight (the upper end);
   - fights that cost half the hall or more rise by no more than 1 in 100;
   - over the whole two years no more halls are lost than two of the 44, and the upper end of the dead is below 2 a hall.
   A change that also touches halls without traps (`first`) must hold the last three there too.
3. Else the recommendation is to change nothing, or something that is no rule of the fight.

Given apart, deciding nothing: by peril, by kind, by year; the worst fights; the picklocks' ways; the halls of the play-tests against the script's.

## Progress

- 2026-12-29 23:00: the switches of the arms (`src/core/t1879.ts`) and the probe (`test/perf/t1879_traps.test.ts`, its head says how to call it) are on `t-traps-arms`; the saved fights on `t-traps-states`: the 57 of Years 1 and 2 (`new_*`), the play-tests' saves (`Goldstair_p3_*` and so on) and 22 fights of a person's halls, saved as they begin (`hand_*`).
- The 22 were chosen before any of them was fought: for each ambush, raid and siege that the play-tests met in those years, the last save before it, or the one made as it came. Where a hall had been left alone for more than two days before the fight, the later save was taken: Goldstair of Autumn 2, left alone to Autumn 9, still had the hole that the player closed in those days, and lost 13 of 14 dwarves to its first ambush. That was seen in the trial of the tool at home and is no part of the count.
- Trial run 52696772088 (the saves above, and four halls). Run 52698774506: 160 halls of two years (without traps, with traps, `waits`, `nerve`), the 22 fights in every arm, the 57 with and without squads.
- 2026-12-30 02:10, a fault of the measurement, found in its own numbers and mended before the result was written: the script halls' saved fights were played again with the script's orders at their old times (way `s`). Where a change made the party stay longer, the old all-clear opened the doors to it: without trap springs 3750 of 4486 dead fell after it, and 356 of 787 in the fights as they are. Every number of runs 52698774506 and 52710559140 that comes from replays of `new_*`, `traps_*` and `plain_*` is thrown away. Not touched by it: the whole halls (the script plays them live) and the 22 fights of a person's halls (no old orders in them). The new way `h` holds back whatever opens the hall till the party is gone, and raises the alarm where the script had not yet; the same for every arm. The deciding numbers above stay as they were. One change to the plan follows: script halls' fights are told by way `h`, so nobody sallies in them, and how long a fight lasts is told only from the whole halls.
- 2026-12-30 03:30: run 52726487706, the mended replays; they agree with the whole halls. The result is below.

## The result

[Traps in the first years](../../../reports/audits/2026-12-30-traps-in-the-first-years.md), one page and the detail. In short:

- With a person's four traps 83 of 100 ambushes and raids of Years 1 and 2 end without a dwarf's blow (78 to 88), without any trap 79 (73 to 85). The door and the clock do most of it; the traps halve the dead of an ambush (0.99 to 0.53).
- By the plan's words it is so (both halves of number 1 hold), but the bar was too easy: halls without traps pass its first half too.
- Traps and soldiers are each other's spare. Without either, the play-tests' trapped halls lose 8.4 dwarves a fight instead of 0.3.
- A picklock comes only at perils 3 and 4, in Year 2. With traps 40 came: 20 caged or crushed, 2 at a lock, 1 opened it. An open lock cost nobody.
- None of `first`, `sees`, `waits` and `nerve` lowers the fights without a blow by 10 in 100 with its interval below zero, so number 3 of the plan holds: **change no rule of the fight.** None of them loses a hall either. `nerve` is the only one a player might notice; it costs a few dwarves in the play-tests' halls.
- The dull hours behind the door stay with [T-1749](../../work/T-1749-a-day-behind-the-door.md).

Not looked into: in Craghearth (peril 1, one hall) a raid of 8 cost 14 dwarves with Hearth and the squads on Active, and none with Hearth and no squads. Save: `hand_Craghearth-p1_raid_188_A08-raid-warned` on `t-traps-states`.
