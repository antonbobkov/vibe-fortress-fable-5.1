# T-1626 — Archers of little skill shot about half of our own dead in a siege, and nothing says so

**Closed:** 2026-12-25.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 1 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

A siege broke into the hall, and two squads of archers with skill 2 to 4 shot into a room full of our own fighters.

- In the line I played on, own shots hit comrades about 30 times. **Eight of the 17 who died of that siege were credited to our own archers:** Dagr, Ingrid, Alva and Kolfinna in the fight; Hallveig, both Wilruns and Thrain of infection in the weeks after. The Chief medic, whom I had put in an archers' squad, shot two of them.
- The same siege played eight times over with other orders: 14 more such deaths, in six of the eight.
- The log says "Bodil Embereye has slain Ingrid Emberheart", in the form of a victory. No thought for the shooter, no warning, and no panel says that a green archer may shoot his friends.

## Why

16 § Held shot, by design: a shooter below skill 10 fires through a comrade on its line with a chance of 50% at skill 0, 40% at 2, 30% at 4 (`carelessPercent`, `systems/combat/clear-shot.ts`), drawn anew at each cooldown. In the open that is a stray arrow now and then. In a room, some comrade is always on the line, so a squad draws all the time. A shooter that shoots a comrade does not learn from it either.

Ivar Mossdelve, skill 18, killed one as well (Dagr), and another in a second play. The rule holds a shot only for who stands on the line when it is loosed.

## How to reproduce

`A06-gate-open` or `A05-siege-warned` in `out/t-playtest-43-saves/`: set all squads to Active and pursue, play three days, and look for "hits" lines between two dwarves.

## What to do

1. My pick: a comrade **who is in a melee** on the line, or beside the target, is never careless about: the shooter holds and steps aside. The careless shot stays for a comrade who walks across.
2. Say it. "Bodil's arrow has hit Ingrid by mistake." and "Ingrid Emberheart has died of Bodil's arrow." in place of "has slain", and a thought for the shooter that lasts (*I shot one of ours*). That is a better story than the kill.
3. The Military panel warns under a squad of archers whose skill is below 10: "Green archers: they may hit your own when fighting is close. Post them on a wall."

An arena should tell what 1 does to a raid in the open; goblin archers follow the same rule, so they grow safer for their own as well.

## Done when

The siege above has under one death by own arrows a play, and each that is left is told as a mistake.

## Decision

2026-12-25 (orchestrator): All three. A comrade in a melee on the line or beside the target is never shot past carelessly; the careless shot stays for one who walks across. Goblin archers follow the same rule. A comrade hit or killed is told as a mistake, with a thought for the shooter.

## Outcome

Nobody shoots carelessly past one of its own in a melee, whatever its faction (16 § Ranged resolution, Never past a comrade in a melee). A comrade hit or killed is told as a mistake, the shooter has `shot_one_of_ours` or `killed_one_of_ours`, and the Military panel names the green archers.

Means a fight ± 95% from `test/perf/t1626_own_arrows_arena.test.ts` on GitHub. Open and room: 60 fights each. Siege: the play-test's `A05-siege-warned`, all squads active and on pursue, five days, 12 plays.

| Scene | Own hits | Dead by own shots | Own dead in all | Enemy dead | Enemy dead by shots |
|---|---|---|---|---|---|
| Open, crossbow 3 | 1.30 → 1.28 ± 0.49 | 0.73 → 0.73 ± 0.19 | 9.40 → 9.40 ± 0.88 | 11.20 → 11.20 ± 0.32 | 7.08 → 7.08 ± 0.49 |
| Open, crossbow 10 | 0.07 → 0.08 ± 0.07 | 0.07 → 0.08 ± 0.07 | 3.62 → 3.65 ± 0.47 | 8.25 → 8.28 ± 0.73 | — |
| Room, crossbow 3 | 1.32 → 0.57 ± 0.19 | 0.37 → 0.18 ± 0.12 | 12.13 → 12.35 ± 0.68 | 11.43 → 11.45 ± 0.41 | — |
| Room, crossbow 10 | 0.03 → 0.03 ± 0.05 | 0.03 → 0.03 ± 0.05 | 8.95 → 8.95 ± 0.46 | 12.40 → 12.58 ± 0.29 | — |
| Siege | 57.92 ± 17.83 → 1.33 ± 1.33 | 5.17 ± 1.34 → 0.25 ± 0.35 | 33.33 ± 10.56 → 28.25 ± 10.78 | 27.33 ± 1.94 → 26.25 ± 3.43 | 3.42 ± 1.06 → 2.00 ± 1.23 |

- **The price is waiting.** In the siege the archers' idle ticks went from 919 ± 476 to 5054 ± 2629 a play, and the longest wait of one from 251 to 538 ticks: they stand in a one-tile corridor behind the comrades who fight in it, where no tile has a clear line.
- **Tried and dropped:** a held archer with no clear tile beside it goes on toward its target. The siege gave 0.17 ± 0.33 dead by own shots, and no less idling (6226 ± 3289).
- **The open is unchanged.** What is left there is the careless shot past one who is not in a melee, as decided.
- **Changed the same day:** the rule is the hall's alone. Raiders who spared their own killed 3.5 more of twelve soldiers a raid at peril 4, so a raid's archers and a caravan's guards are careless again ([why raids grew deadlier](../../../reports/balance/2026-12-25-raids-grew-deadlier.md)).
