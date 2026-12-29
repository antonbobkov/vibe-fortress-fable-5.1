# T-1854 Raids and sieges at perils 1 to 3 kill more than a week ago

**Closed:** 2026-12-29.

**Source:** the week's sweep ([report](../../../reports/audits/2026-12-28-week-sweep.md)) · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Six nine-year halls of the script: 55 dead outside ambushes on 12-21, 86 on 12-27, 120 on 12-28. Most of the last 120 fell in two halls, one to a siege and one to a raid of 24, so part of it may be chance. The script was tried and is not the cause: on the same code the mended one loses no more than the old. At peril 4 deaths fell from 441 to 161 in the same week. The owner has been asked whether sieges are too hard; the answer decides what the right number is.

## Done when

- The raids and sieges of the same halls are replayed from the tick they arrive, on the code of 12-21 and of today, paired, and it is said whether they kill more or not, with the interval.
- If they do: which change did it, and what to do about it, as a proposal. No change of the balance before the owner's answer.

## What the sweep's halls say already

Counted from the week's sweep's own results (every raid and siege on the gate, dead of the hall within four days of its arrival, before the next one; perils 1 to 3; 2026-12-28, before any new run). No new game was played for it.

| Halls | Code | Raids and sieges | Raiders | Dead | Dead per 100 raiders (95 %, whole halls drawn) | The worst ones |
|---|---|---|---|---|---|---|
| ten, five years | 5b59b533f, 12-21 | 71 | 1602 | 114 | 7.1 (0.7 to 17.0) | 33, 30, 11, 9 |
| | 66e82b7c8, 12-24 | 64 | 1237 | 23 | 1.9 (0.8 to 3.2) | 5, 3, 3 |
| | 470721886, 12-26 | 68 | 1543 | 49 | 3.2 (1.2 to 7.7) | 22, 3, 3 |
| | b4197db65, 12-27 | 75 | 1760 | 15 | 0.9 (0.1 to 1.5) | 5, 3, 3 |
| | 0de97b18c, 12-27 | 74 | 1709 | 35 | 2.0 (1.1 to 3.0) | 6, 5, 4 |
| | ecf9fd135, 12-27 | 70 | 1569 | 23 | 1.5 (0.4 to 2.7) | 7, 4, 3 |
| | 982ff3f7b, 12-28 | 74 | 1731 | 99 | 5.7 (0.6 to 15.5) | 71, 7, 3 |
| | 2ee1f345c, 12-28 | 72 | 1651 | 29 | 1.8 (0.9 to 2.7) | 6, 3, 3 |
| the six of the 55 and the 120, nine years | 5b59b533f, 12-21 | 88 | 2198 | 39 | 1.8 (0.8 to 2.7) | 5, 4, 4 |
| | f09211090, 12-27 | 90 | 2276 | 49 | 2.2 (1.0 to 3.2) | 7, 6, 4 |
| | 982ff3f7b, 12-28 | 81 | 2028 | 144 | 7.1 (1.0 to 20.2) | 71, 33, 9 |
| | 2ee1f345c, 12-28 | 91 | 2280 | 120 | 5.3 (0.7 to 11.8) | 33, 22, 9 |

A raid mostly kills nobody or one; now and then one gets in and kills twenty to seventy, and it did so on 12-21 as well (33 and 30 in two of the ten halls). The six halls that made the 55 were the ones where that did not happen. So chance is likely; the replays below are to say so, or not.

## The plan

Written on 2026-12-28, before the first run.

**The tool** (`test/perf/t1854_siege_replay.test.ts`, on the branch `t-siege-cause`). A hall is played by the script. At the end of the tick in which a raid or a siege arrives, the game is saved, and the script's commands of the next four days are written down. Each such state is then played on from its save under those commands, several times: each time combat's stream of chance is moved on a little first, so that the same raid is fought again with other luck. An order that ends the alert waits until the party is gone. A replay ends four days after the arrival, or half a day after the party has gone.

**Better than switches:** today's code loads a save of 12-21. So the states of old halls are played on both by the code of 12-21 and by today's. That tests all of the week's changes in the fight at once, also those that cannot be switched.

**Halls.**

- On 5b59b533f (12-21): the ten halls of the table and p1-2, five years each, and p1-1, p1-2, p2-2 and p3-1 nine years.
- On today's code (6e814d549): twelve halls, p1-1 to p3-4, nine years.
- On 2ee1f345c, the two halls with most of the dead: p1-2 to the siege of Year 9 (day 979), p2-1 to the raid of day 675. In these the deaths are read one by one.

**Arms.**

- States of 12-21: the code of 12-21 and today's.
- States of today: today's code, and the same with one thing off: the front of a tile (T-1630); going round (T-1678); squads that leave their post for one who is fought (T-1696, T-1784, T-1833); ladders and the catapult (T-1470); what an old hall's raid comes for (T-1738).
- Not switched, and seen only in the first comparison: healing, bandages and infection, the alarm that wakes and calls indoors, artifacts, held shots, morale.

**The number that decides:** all of the hall who die in the replay, today's code less that of 12-21, per raid or siege, on the states of 12-21. Its interval: the middle 95 % of 10,000 draws of whole halls.

| Outcome | What it means |
|---|---|
| The interval lies above zero | The fight has become deadlier. The arms say by what; the proposal is about that change |
| It holds zero, and its upper end is below one dead a raid | The code of the fight is not the cause. 55, 86 and 120 are chance, or the halls themselves are otherwise (fewer soldiers, worse kit, larger parties); the states of today against those of 12-21, both on today's code, tell which |
| It holds zero and is wider | Not known; said so |

An arm counts as a cause only if its own interval lies wholly below zero; with five arms one of them may do so by chance, so it is a lead and no more, unless the first comparison says the same.

**One more arm, the stair rule of T-1836** (added 2026-12-28 23:20 on the orchestrator's word, before any replay had been read). The rule as it stands on `t-stair-fight` at 28326147c: soldiers on `pursue` stop at the landing of a stair with foes on it, unless outnumbered more than two to one. It is not in today's code; the arm turns it on. In 193 ambushes it took soldiers' deaths from 99 to 81 and all deaths from 195 to 190. What decides, on the states of 12-21 and of today together, each fought eight times with the rule and eight without, all played by today's code:

- **It goes in** if deaths in all (soldiers and others) in raids and sieges are not up: the mean change per raid is at or below zero, or the upper end of its 95 % interval (whole halls drawn) is below 0.2, one more death in five raids.
- **Else it stays on the shelf.** Soldiers and others are given apart, and decide nothing.

Added 00:25, when the first 280 pairs were in: they are the same to the last blow but one, so in a raid the rule as good as never acts. The script keeps its squads at a station below under the alarm; only a squad on its way to another level can be stopped at a stair, and in an ambush the script sends them up with a kill order. A player may do that in a raid as well. So two arms more, on the states of today, four fights each: every squad sent at the party with a kill order all the while, without the rule (`sally`) and with it (`sallystair`). They do not change what decides, but if the rule plainly costs lives there (the interval of all deaths above zero), the advice is not to merge it.

The front of a tile (T-1630) is settled by fresh ambushes (67 soldiers dead with it, 65 without), so its arm is left out.

## Progress

- 2026-12-28 22:15: the probe is written and tried on one raid. The halls play in Measure run 52462467817 (seven jobs; artifacts `case-0` to `case-6`, each with `states/`). Next: put all `states/*` on a branch `t-siege-cause-states` (files at its root), then run `replay:` games of the probe (see its head) on it, and read `out/replay*.json`.
- 23:20: the two bad halls did not come out as in the sweep: p1-2 lost 3 to raids in nine years, not 42, and p2-1 lost 2 by day 641. My probe had not answered the game's offers (a guest, a feast) as the sweep's did; that alone made another history. They are played again with the answers (`R_YES=1`), to have the bad fights themselves. The states so far are on `t-siege-cause-states`.
- 23:45, runs: halls 52462467817; the two bad halls as in the sweep, and the first replays of old states (old and today's code) 52471390074; the stair arm on those 52471628456; four more old halls, all three arms, in the run started at 23:45. Still to start: replays of the nine-year halls of 12-21 and of today, once 52462467817 has finished.
- 2026-12-29 00:20: today's code with and without the stair rule on the states of today: runs 52479026985, 52479367445 and one started at 00:20 (p1-1, p1-2, p2-1, p3-1). The unmoved replay gives the hall's own deaths in 48 of 49 fights of the old halls, so the replay is true. Read the results with `rep*.json` rows: `state`, `tree`, `arm`, `luck`, `n` (dead).
- 00:30, **the first comparison, on seven five-year halls of 12-21** (38 raids, 11 sieges, each fought eight times on each code): 2.46 dead a fight on the code of 12-21, 2.50 on today's; today's less the old +0.04 (-0.71 to +0.69). The code of the fight is not the cause. One and the same raid kills 3 seven times and 70 the eighth (p1-4, day 519), or 13 to 74 (p3-4, day 364). The nine-year halls of 12-21 are still to be added (run 52462467817, `case-2`).
- The stair rule changed nothing in 279 of 280 pairs so far. Next: `replay:0/2:new_<hall>:new:sally+sallystair+breach:4` over the twelve halls `new_*`; the ladders' arm `breach` has not been run.
- 00:50, **where the dead of the two halls died** (the sweep's own games, played again: siege of day 979, 33 dead; raid of day 675, 22):
  - p1-2 (42 dead, sieges of days 644 and 979): the script's well was never finished. Its floodgate stood "constructing" for years, and the stair dug for it led from the brook past the gate into the halls. The siege walked down it without breaking a door. The hall had five soldiers for eighty dwarves; all five died by the foot of the stair, then 28 others, most of them running away in the halls. `test/perf/t1854_way_in.test.ts` looks for such a way in 307 states (25 halls): this hall is the only one with it.
  - p2-1 (raid of 24, day 675): the captain called for one dwarf (T-1738), the script refused, and then the raid picked the lock and raised a ladder (T-1470) onto the upper halls, outside the second line of doors, where dwarves slept and worked. 13 of 15 dead in the replay fell there, no soldier among them.
- 2026-12-29 01:15: today's code, twelve halls of nine years: 62 dead in 179 raids and sieges (0.35 each, worst 5). The halls of 12-21 in this round: 126 in 103 (1.22 each, worst 38). The game's own alert names p1-2's open stair ("The hall still lies open", (25, 44, 32)); the script does not heed it. Runs of `sally`, `sallystair` and `breach` started 01:08 to 01:11.
- 01:45, **a lead**: p2-1's raid of day 675 kills 15 to 22 in twelve fights, and 1 to 5 in six with the captain's call for a dwarf (T-1738) taken off; without ladders it is the same (14 to 21). The arm `aim` (eight fights) now runs on every raid of today's halls that came with a call or for a road; until it is in, this is one raid.
- 02:15, **the lead of 01:45 is withdrawn**: the arm `aim` is no fair test. The script shuts its doors when the captain's call runs out (about tick 1,200); with the call off the raid is inside at tick 400 to 1,000, before the recorded orders. 22 raids: 0.29 to 8.70 dead in today's 21, 16.3 to 2.5 in day 675. Neither says what the call does.
- 02:15, **outcome** (runs above, and `aim` 52493882516, `sally`/`sallystair`/`breach` 52488027315, 52488152195, 52488385101, 52489600716):
  - The fight: 103 raids and sieges of 12-21 in eleven halls, 1.48 dead on the old code, 1.69 on today's: +0.20 (-0.23 to +0.61). The first count, seven halls and 49 raids, gave +0.04 (-0.71 to +0.69). By the plan: holds zero, upper end below 1, so the fight's code is not the cause.
  - The stair rule: 282 raids and sieges, -0.01 (-0.03 to -0.00); soldiers -0.01, others 0.00. It goes in by its rule, though it seldom acts here.
  - Not run: the arms `round` and `help` (`help` cannot act under the hearth alert), since the whole of the fight showed no rise to divide.
  - The report: [raids and sieges](../../../reports/audits/2026-12-28-raids-and-sieges.md).
- 02:22: run 52488027315 (the last quarter of `sally`, `sallystair` and `breach`) was cancelled by me for the time; those three stand on 127 of the 179 raids.
