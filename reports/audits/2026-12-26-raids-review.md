# The hall's own raids, read as a whole

**Date:** 2026-12-26 · **Branch:** t-review-raids · **Base:** t-leftovers f95eeb69e, later t-batch-next 5dde9088a · **Spec:** [27](../../docs/02-systems/27-sorties.md)

About a dozen agents built the raids side by side. This is one reading of all of it, for faults a player can meet, above all where two parts touch; and a script that plays halls with raids by chance and looks at them every day.

## Summary

- **Ten faults were found and mended**, each with a test that fails without the mend. None needed a new feature or a changed number.
- **The worst lost the player's things:** spare arms and armour of the hall flew to soldiers who were away on a raid, and what they had on was overwritten.
- **Most of the others are of one kind:** something happened at home, or at the place, while the party was on the road, and the homecoming did not know of it.
- **Saves and determinism held.** No save differed from its game, in any state of a raid, on any day of any seed played.
- **Nothing was filed.** Two small things are left as they are (below).

## Faults, in the order a player would mind them

Lines are those of the finished branch.

| # | What the player met | Where | Mended |
|---|---|---|---|
| 1 | A soldier on the road was given spare arms and armour from the hall's stock. They vanished from the hall, and on his return his own kit and the new did not agree: things doubled or lost. | `src/systems/combat/equipment.ts:581` | One who is away is passed over. |
| 2 | The ransom was paid while a raid was on its way to the same place: the goods paid were gone from the hall and from the place too. The same for anything else that came to the place meanwhile. | `src/systems/sorties/road.ts:119`, `:654` | What came since the party left is added to what the fight left. |
| 3 | A captive whom a raid had gone for, and might have with it on its way home, was given up for dead, ransomed or walked in by himself. | `src/systems/sorties/held.ts:113` | No other end while a raid that went for him is not home. |
| 4 | A party called in away from the enemy came in at the safe edge, but the captives it had freed stepped on at the old gate, among the enemy. | `src/systems/sorties/held.ts:175`, `road.ts:624` | They come in where the party does. |
| 5 | A raid that was lost, but had killed the last of the holders, left the place as strong as before, and dug mounds closed again. | `src/systems/sorties/road.ts:639`, `:676` | The place is as the fight left it, whoever is left to tell. |
| 6 | An artifact could be in the hall twice: once dropped at the gate by a captain, once more in the takings. | `src/systems/sorties/loot.ts:52` | One that is on the hall's list, and not away, is not laid again. |
| 7 | Bandits sold a stolen thing while a raid was carrying it home. And a line of the grudge book about several things stayed open for ever when the last of them to come home was an artifact. | `src/systems/sorties/grudge.ts:338`, `:348` | Bandits wait for the raid; a line closes when all of it is home. |
| 8 | A dead king whose ring was worn by a soldier on a raid forgot it for good, as if it had been destroyed. | `src/systems/threats/grave-walk.ts:39` | He waits until the ring is home. |
| 9 | After a muster's question that had waited behind a page (labour manager, far map), the hall stood still when it was answered. | `src/app/game.ts:1443` | The hall has its old speed back. |
| 10 | The list of who is away counted one held captive twice, and named the dead and lost animals as still with a party on its walk home. An order could name one dwarf twice, or a soldier as a helping hand; only a script could give such an order. | `src/ui/sorties/words.ts:59`, `:113`, `src/ui/panels/sorties.ts:279`, `src/systems/sorties/rules.ts:182`, `:201`, `index.ts:330` | Counted once; those who came home; such an order is put right or refused. |

Tests: `test/unit/sorties/raids-review.test.ts` (1 to 8 and 10) and `test/unit/sorties/muster.test.ts` (9).

The specs [27](../../docs/02-systems/27-sorties.md) and [18](../../docs/02-systems/18-threats-monsters-and-raids.md) now say what was mended in 1 to 5, 7 and 8, where they had been silent.

## Halls by chance

`test/unit/sorties/raids-fuzz.ts` draws a hall and plays it: raids of every way on places of every kind, called-off musters, answers, ransoms, calls to come in, robbers, artifacts. About half of the fights end as chance has it, so that captives, lost parties and emptied places come up often. Every day it checks:

- every dwarf, beast and thing is in exactly one place, and nothing is named that is gone;
- nobody is gone who did not die;
- each artifact is once on the list and once in the world;
- everybody who went on a raid is told of once;
- a save is the game, and every ninth day save and game are played on side by side for a day;
- the send screen, with its trials, leaves the hall as it was.

A short run of it (one hall, 20 days) is a unit test, and fails without mend 1. The long one is `test/perf/t_review_raids_probe.test.ts`.

**On the mended code:** 48 halls of 160 days each (7,680 days, 423 raids sent) gave no fault (GitHub runs 51926033511, 51926035909, 51926038333, 51926040717). Every kind of place was raided. Ransoms came up only three times, and a robbed great beast once, so those rest mostly on the tests written for them.

Those ran before the speed audit's change to how a fight is made up after a load was merged. Twelve of the halls were played again with it, and gave no fault either (run 51933308393).

An earlier run of 32 halls, with mends 1 to 7 in but not 8 to 10, stopped on eight findings. None was a fault of the game:

- six were the script's own: it had captives taken at a place that nobody held;
- one was a runner who had died at home (below);
- one was a dwarf who had fallen senseless while he fled, and whom the general checker took for one who flees for ever.

The script was put right for these three. Four of the eight were played again to see what they were; the other four captives gave the same finding, and their halls are clean now.

## Found by others meanwhile

- **A save made during a raid's fight held the game up for some two seconds when it was loaded.** The [speed audit](2026-12-26-speed.md) found and mended it. This review compared saves with their games, and not how long a load takes, so it missed it.
- [Play-test 49](2026-12-26-playtest-49.md) filed the wordings and small lines of the raids it met, among them goods that robbers carry to a camp the hall has just emptied (T-1722, line 9).

## Left as it is

- **A runner who dies at home before the others arrive** is missing from their count: "won: 3 of 4 came home". He is in the list of the dead as any other.
- **A led beast that dies in a sneak that turns into a fight** might still be counted among the takings. Seen in the code only, never in play.

## What was read, and what was not

- **Read closely:** `src/systems/sorties` but for the cave's ground, `src/core/pocket.ts`, `src/app/pocket*.ts` (the beasts' part not to its end), the trials, the raid screens and panels, the muster and the tale in `src/app/game.ts`, the log's lines, 18's answers to a raid, and every other system that asks whether one is away.
- **Only skimmed:** the code that draws the tale's picture (`src/app/tale-*.ts`). It reads the fight and writes nothing to the hall.
- **Not compared line by line:** the tables of [places](../../docs/03-content/places.md) and [tales](../../docs/03-content/tales.md) with the content. Existing tests check some of the places' numbers.
- **Not tried:** watching a film in the running game in a browser. That a filmed fight ends as an unfilmed one rests on the code and the existing tests.
- **Old saves** from between the parts of the build were not at hand. Every later field of the raids' state is optional and is read as "none" where it is absent, by the code; no such save was tried. The mends add nothing to a save.
