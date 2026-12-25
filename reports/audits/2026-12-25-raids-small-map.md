# A second, small map for the hall's own raids

**Date:** 2026-12-25 · **Task:** T-1645 · **Branch:** t-raids-spike · **Code:** `src/app/pocket.ts`, `src/core/pocket.ts` · **Measure:** `test/perf/t1645_pocket_cost.test.ts`

The dwarf raids' design has the fight abroad played out on a map of its own by the game's own rules. It named three tests, and a simpler way (frame A, a ledger of weights and dice) if one failed.

## Decision

**The small map.** All three tests pass.

| Test | Limit | Found |
|---|---|---|
| Systems that had to change | 5 | **0** |
| 14 against 40 goblins | 4 s | **1.1 s** on average, 1.4 s at most; **3.7 s** at most for the hardest party I could make |
| A tick over 100 ms because of it | once in 20 raids | **none** in 140 fights; the longest was 52 ms, and the making of the map 83 ms at most |

Two things passed only after a mend, and are said below: the hardest party was over 4 s in 3 fights of 20, and the making of the map in a very old hall was 101 ms once.

## What was built

A plain record goes in: a seed, the ground, the party with all it carries, the holders, the turn-back order. A result comes out: how it ended, who is home, left or dead, what they carry, where the rest lies, the chief moments, and a digest. Between them is a small game on 48 x 48 x 3 that can be run whole or in slices. The ground is made by hand: a passage and a den, and a camp in a wall with one gap.

Not built, and so not measured: sneaking, carrying the wounded, a medic's work, loot, war dogs, gates and traps, and writing the result back into the hall.

## 1. Does the fight run unchanged?

Yes. Combat, wounds, paths, threats, dwarves, items, buildings, animals, traps, magic and materials run as they are; jobs are loaded with their board at rest.

- **It is the same fight.** With all 21 systems of the game on the small map, the three fights tried gave the same digest as with these 11. A test keeps two of them so.
- **Needed in every fight:** 05, 10, 11, 13, 14, 16, 17, 18. 08, 19 and 25 changed nothing in the fights tried; they are kept for wild beasts, traps and blooms.
- **Only one world is assumed nowhere.** World, ids, dice, readers and services all belong to a world. What modules share is worked-out tables that depend on their key alone.
- **18's schedule is shut through its own saved state**, so no thief walks into the cave.

## 2. Is it always the same?

Yes, in every case tried. Each is a test:

- whole, or in slices of 1, 7 or 500 ticks, and from the record written out and read back: the same result and the same hash of the whole small world, in each of the three fights;
- with a save and load of the hall in the middle;
- the hall's hash is the same with a fight beside it and without one. The hash covers its dice.

## 3. What does it cost?

Twenty fights each. Processor time, on a desktop at about three times its cores with this at the lowest priority, so a quiet machine should do better.

| Fight | Ticks, average (longest) | Whole fight, average (most) | Longest slice | Twelve trials |
|---|---|---|---|---|
| 7 against 5 beasts in a cave | 562 (760) | 0.3 s (0.7) | 40 ms | 3.4 s |
| 7 against 13 goblins | 790 (1,081) | 0.6 s (0.9) | 12 ms | 6.8 s |
| 14 against 40 goblins | 534 (602) | 1.1 s (1.4) | 23 ms | 12.8 s |
| 14 masters in steel against 40, no turning back | 1,595 (2,394) | 2.3 s (3.5; 3.7 by the clock) | 52 ms | 27.5 s |
| 54 on the map and nobody goes in | 2,010 | 2.6 s (2.7) | 27 ms | 31.2 s |

- **The third row flatters.** That party is dead after some 500 ticks, and a short fight is a cheap one. The fourth and fifth rows were added for that reason.
- **Before the job board was put to rest** the fourth row was 3.3 s on average and over 4 s in 3 of 20 (4.8 s at most). The board looked for dressings for medics who are not there. 100 fights of 100 end the same without it, to the last bolt carried.
- **A slice is two ticks of the fight in each tick of the hall,** so the longest fight is done in a day and nothing is left for the sealing tick. An average slice is 0.8 to 4 ms.
- **After a load** the fight is worked out again to where it was: up to 3.7 s once, usually well under one. It belongs in the load, not in the first tick.
- **An old hall:** the small map keeps the hall's ids. With 20,000 of them the making costs no more; with 200,000 it was 101 ms once in 20, and is now 48 ms on average, 83 at most.
- **Length:** no fight with a turn-back order reached 2,000 ticks. Of the masters', 4 of 20 did.

### Twelve trial fights

- **By the design's limit of 15 s they pass** for the three named fights, and fail for a long one. T-1652 asks for ten seconds on the screen, and at 8 ms of a frame of 16 the clock runs about twice these figures: 7 s for a cave, 14 s for a camp, 26 s for a hold.
- **They cannot be cut short honestly.** The one early end that suggests itself is when the goblins break: that settles who won and saves a third. But 12 of the 30 deaths came after it, so the "dead" on the screen would be too low. Fewer trials when the first ones agree is only a smaller sample.
- **Better is another thread.** The fight needs only its record, which is plain text, so a web worker can run it while the screen stays free. Not tried; the game has no worker yet, though the architecture leaves room for one.

## 4. What crosses, and what comes back?

| | |
|---|---|
| Copied out | body and wounds, attributes, skills, character, friends and grudges, title, labours, mood, kit, rune, spell effects, and every thing carried with what is in it |
| Made fresh | needs (the road's supplies feed them), job, path, post. A reservation is dropped: it is a job's |
| Comes back | body, skills, kit, rune, spell effects, and the things carried with their wear and count |
| Stays as it was | mood, needs, friends |

Everything keeps its id. Each dwarf that went is home, left or dead, and each thing is home, lying at a named tile, or used up: each named once, and no stack comes back larger. A test checks it on nine fights.

An animal's taming is on the list, but no animal has been sent.

## For the tasks that follow

**T-1649, the fight**

- **The wounded.** After a win everybody living comes home. In a retreat nobody carries anybody yet, and whoever is down is left.
- **The order to turn back saves few in the open.** Against 40, 14 dwarves with the order at 6 down lost 13.3 on average; with no order, 13.2. The goblins are as fast and have archers. The odds of a hold need looking at before its wave.
- **Seven in iron at Skilled against 13 goblins won 18 of 20 and lost 1.5 dwarves a fight,** three times the design's aim. A cave cost one dwarf in 20 fights. Hand-made ground: a hint, not a balance.
- **A medic needs the job board,** which is at rest. Either bind wounds by a direct call, or wake the board when there is a medic.
- **Bolts shot are not picked up**, and the kit of the dead lies where they fell. The result names both.
- **Writing back** must go through 13's own calls, or its counts will be wrong.
- The sizes and tick limits stand in `src/core/pocket.ts` until document 27 owns them.

**T-1651, the tale run again**

- **Save the record, not the fight.** But a record is 25 KB for 7 dwarves and 52 KB for 14, not the design's 6 KB. About three fifths of that is things carried. Twelve would be over the 150 KB meant for the whole section. Packed they are 2 to 4 KB each, and the save is packed as a whole. Writing a thing without its default fields should help more; not tried.
- **A later version that changes any fighting rule changes the fight.** The digest is narrow on purpose (the end, the tick, and who stands where in what state), so other changes do not spoil a tale. If it differs, show the written tale.

**T-1652, the estimate**

- Use a worker, and do not cut a trial short. Without one, a hold's estimate is about half a minute.

## My own errors

- My first cost figures for 14 against 40 looked good only because the party died fast.
- I first ended a won fight with the dwarves who were down left behind.
- The moment "they broke" was first written when the last goblin was gone, about 370 ticks late.
- I first left 05 out; 13 cannot do without it.

Sweep: skipped (light-testing week). Nothing the released game runs has changed.
