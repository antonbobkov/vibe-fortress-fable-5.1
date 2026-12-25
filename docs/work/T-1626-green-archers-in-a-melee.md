# T-1626 — Archers of little skill shot about half of our own dead in a siege, and nothing says so

**Source:** [play-test 43](../../reports/audits/2026-12-25-playtest-43.md), finding 1 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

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
