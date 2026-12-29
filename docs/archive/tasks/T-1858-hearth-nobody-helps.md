# T-1858 — Under Hearth nobody helps a comrade who fights at the door

**Closed:** 2026-12-29.

**Source:** [play-test 63](../../../reports/audits/2026-12-29-playtest-63.md), finding 1 · **Kind:** rule that surprises · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

An ambush of ten stood before the door (save `s07-su4-ambush`, Summer 4 of Year 10). I did what the danger line says: [3] Hearth, and every squad at home on Active. Snorri Runedelve went to the door passage alone, had a foe before him, and fought ten goblins for eleven hours until he was dead. Twelve soldiers stood at their posts eight tiles off all that time. Their panel said "5 at post" and "pursue: chase foes".

The rule is meant (16 § To a comrade: "Under the Hearth alert nobody goes": the alert keeps people in). But the fight was at the hall's own door, and the panel does not say it. The same save under [2] Watch: all thirteen go together, ten goblins dead, none of ours.

One run each from three more saves (Hearth against Watch):

| Save | Goblins dead, Hearth | Watch | Ours dead, Hearth | Watch |
|---|---|---|---|---|
| s18, a horde of 34 | 13 | 20 | 0 | 0 |
| s19, an ambush of 10 | 7 | 6 | 1 | 1 |
| s22, a siege of 64 | 10 | 20 | 1 | 1 |

So Hearth is no disaster, but it never did better, and once it cost a soldier in plain sight of his squad.

- Under Hearth a soldier goes to a comrade who is fought in the hall or in its entrance (a tile under a roof, or within a few steps of his post), and not out into the open.
- Or, at the least: the squad's "Now" line says that under Hearth they stay at their posts, and the danger line offers [2] to a hall that has squads.

**Check:** a unit test with one soldier fought in the passage and the squad at a post near by, under Hearth; `s07-su4-ambush` played from the save; the measure of T-1854 (raids and sieges) before and after, since it changes fights.

## The rule and the plan of its measurement

Written on 2026-12-29, before the first run.

**The rule.** Under the Hearth alert *To a comrade* (16 § Squads) works as it does under Watch, with two limits more: the one who is fought must be inside the doors (16's own word for it: under a roof, in no cavern, with something the hall has built or a zone within 8 tiles), and whoever goes must have a way to him under roofs all along, of 60 steps at most. So nobody sets out through a door for one who is fought outside. The rest is as it was: they go together, and not when they are plainly outnumbered. What a soldier on `pursue` does once he sees a foe is not changed: he went out to him under Hearth before.

**The tool** is T-1854's replay (`t-siege-cause`), on the branch `t-hearth-measure` as `test/perf/t1858_hearth_replay.test.ts`: a raid, a siege or an ambush is fought again from the save of the tick it arrives, with and without the rule, with the same moves of combat's chance.

**The states.** The 179 raids and sieges of the twelve nine-year halls `new_*` on `t-siege-cause-states`; and every ambush, raid and siege of twelve halls nobody has replayed, `three-years-p1-5` to `p1-8`, `p2-5` to `p2-8`, `p3-5` to `p3-8`, five years each on today's code without the rule. None is left out and none is added; a job that fails is run again.

**Two ways of playing them,** since the script gives kill orders in many ambushes, and with a kill order the rule does not act:

- *As the script did*: its own orders of those four days. Four fights a state and arm.
- *As the danger line says*: Hearth, and every squad on Active with no orders, from the arrival of the raid or the spring of the ambush until the party is gone. The script's own orders to squads and its alerts are left out meanwhile; its stations and stances stay. Eight fights a state and arm.

**The number that decides:** all of the hall who die, with the rule less without it, a party (raid, siege or ambush); its interval is the middle 95 % of 10,000 draws of whole halls. The rule goes in if

1. in each of the two ways of playing, over all states together, the mean change is at or below zero, or the upper end of its interval is below 0.2 (one more death in five parties); and
2. the saved case `s07-su4-ambush` comes out better: fewer of the hall dead in all over 24 fights with the rule than over 24 without.

Else the smaller thing is done: the panel and the danger line say it.

Given apart, and deciding nothing: ambushes, raids and sieges; soldiers and others; who died in the open; foes killed; the saves s18, s19 and s22.

## Progress

- 2026-12-29 09:22: the rule is on `t-hearth-helps` (`combat/to-comrade.ts`), the probe and a switch on `t-hearth-measure`. Runs: the twelve fresh halls 52573869905; the 179 old states and the four saves 52573884313 (states on `t-hearth-measure-states`).
- 10:14: eleven fresh halls are played; p1-5 broke on day 519 with a raid just come, by a fault of the test script (its smelter is gone, and its standing order for coal throws `not_found`). It is played again with the error caught, run 52583210276, so that none of its fights is left out. The 159 fresh states there are (`t-hearth-measure-fresh`) are fought in run 52583226368. No result has been read yet, but for two fights of s07 with each arm, played at home to try the tool.
- 10:40: p1-5 is played again to the end, the same up to the raid of day 518; its two missing states are fought in run 52587705432. All 340 states are in, no fight failed.
- 12:51: the result, read when all runs were done.
- 13:35: CI is green on the finished code (run 52615709945, e2e included).

## What came out

340 raids, sieges and ambushes in 24 halls. Dead of the hall for each party; change with the interval of 95 in 100.

| | Without | With the rule | Change |
|---|---|---|---|
| **The script's orders** (4 fights each), all | 0.49 | 0.46 | -0.03 (-0.06 to -0.01) |
| ambushes (85) | 1.00 | 0.90 | -0.10 (-0.20 to -0.04) |
| raids (200) | 0.31 | 0.30 | -0.01 (-0.02 to 0.00) |
| sieges (55) | 0.36 | 0.37 | +0.01 (0.00 to +0.04) |
| **Hearth and Active, no orders** (8 fights each), all | 1.73 | 1.46 | -0.26 (-0.49 to -0.07) |
| ambushes | 1.82 | 0.94 | -0.88 (-1.47 to -0.40) |
| raids | 1.74 | 1.65 | -0.09 (-0.30 to +0.07) |
| sieges | 1.54 | 1.60 | +0.07 (-0.10 to +0.29) |
| of all: soldiers | 0.48 | 0.45 | -0.03 (-0.06 to 0.00) |
| of all: others | 1.24 | 1.01 | -0.23 (-0.44 to -0.06) |
| of all: died in the open | 0.15 | 0.15 | 0.00 (0.00 to +0.01) |

The saves of play-test 63, 24 fights each way, Hearth and Active: s07 (the ambush at the door) 11 dead without, **2** with; s19 (ambush) 15 and 10; t18 (the raid of the day after s18) 1 and 1; s22 (siege of 40) 100 and 68.

**By the plan it goes in:** both means are below zero, and s07 is better.

What to know beside it:

- It acts seldom: in 23 of 100 of these fights, and in 14 of 100 with the script's orders. In 285 of the 340 states the mean is the same with it and without; 42 are better, 13 worse.
- The gain is in ambushes. In sieges it is not shown to help, nor to harm.
- Nobody trickles out: as many die in the open as before. **But s22 is another picture:** all 68 dead were soldiers, some 36 of them in the passage behind the gate (its roof was open by then, so the probe counts them as in the open) and some 20 out before the gate; without the rule 7 died out there, and 35 civilians indoors, none with it. In two of its 24 fights the whole guard of 19 fell there; without the rule the worst was 13. So a siege of 40 met at the door by everybody is mostly won sooner, and now and then lost whole.
- Fights that cost ten or more: 122 of 2,720 without, 75 with. The worst: 63 and 68.
- The replay gives the script's other orders at their old times, though the fight goes otherwise. The halls are all the script's.

A fault of the script by the way: `keepCoal` throws when the smelter it knows is gone (p1-5, day 519), and ends the game: [task](../../work/T-1866-script-coal-without-smelter.md).
