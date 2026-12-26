# T-1745 — Six traps and an open door still send a siege of forty home

**Closed:** 2026-12-26.

**Source:** [play-test 52](../../../reports/audits/2026-12-26-playtest-52.md), finding 1; follows [T-1727](T-1727-five-traps-send-a-siege-home.md) · **Kind:** fault, balance · **Severity:** high · **Size:** S, and a measurement · **Needs:** nothing · **Status:** open

## What was seen

The hall of play-test 50 on the day of its siege, with T-1727 in. Both doors open, every squad stationed at the far end of the hall. The siege came down the stair at 08:00 and turned back about two hours later. 38 of 40 fled, 2 fell, nobody of ours was hurt: "It was the traps. We only set it." Four tries of four, from one save shifted by 0, 29, 150 and 300 ticks.

With the inner door locked the same siege stays for a day. So the best plan is to leave the door open, and no player would guess it.

With soldiers behind the open door: six traps, 28 of 28 left in four tries; four traps, 27, 27, 27 and 0; no traps, 0 in four tries.

## Cause

Morale, read every three ticks: 100, then 93, 86, 79, 72 as the first four traps sprang, 56 at the fifth, 39 at the sixth, 20 three ticks later.

- `shakeByTrap` (`src/systems/threats/morale.ts:81`) takes 7 from a party of 40 for the first spring of each trap, so six traps take 42.
- That brings them to where the first raiders lose their nerve (`nerveOf`, same file: up to 49 for an archer). A flight is a casualty (`countCasualty`) and takes more, so the next one runs. From 56 it does not stop.

T-1727 measured the save with the door locked, where they do not walk through all the traps.

## How to reproduce

`sday` in `out/t-playtest-52-saves/`: Hearth alert, inner door (39,51,z27) to Open, squads to (29,43,z27), run four hours.

## What to do (own pick)

1. **Traps alone never take a party of more than 25 below 60.** They shake it, and what breaks it is a fight. Deaths and the loss of a captain count as they do now.
2. Measure in the gateway arena with the door **open and locked**, with 0, 4, 6, 8 and 12 traps, and with and without soldiers.
3. Do not make it harder in the same step for a hall that has soldiers and no traps: it lost every time.

## Done when

In `sday`, by the steps above, the siege reaches the hall in most tries, and with thirteen soldiers behind six traps the hall still holds in most.

## Decision

A trap takes the morale of a party of more than 25 no lower than 60 (`MORALE_TRAP_FLOOR`). The dead, the fall of a captain and a fight count as before. A party of 25 or fewer: nothing changes.

The floor alone gives the first aim and not the second. With it six traps and nobody hold nothing, but neither do six traps and a dozen soldiers in iron (0 or 1 of 12 in the gateway arena), as each dwarf felled gives the siege 5 back. So a second rule goes with it, the fairest to a player who prepared: the first blood that each of the hall, dwarf or beast, draws from such a party **behind the traps** costs it a point of morale for each trap that has hurt it, 5 at most (`MORALE_TRAP_FOE`). The traps shake the siege, and whoever stands behind them breaks it.

Halls held of 12, a siege of 40, level ground, soldiers of level 10 in iron (`t1727_gateway_arena`), before → now:

| Traps | Door | nobody | 6 soldiers | 12 soldiers |
|---|---|---|---|---|
| 0 | either | 0 → 0 | 0 → 0 | 0 → 0 |
| 4 | open | 0 → 0 | 0 → 3 | 0 → 9 |
| 4 | locked | 0 → 0 | 0 → 0 | 0 → 2 |
| 6 | open | 4 → 0 | 6 → 6 | 3 → **11** (2.3 of 22 dead) |
| 6 | locked | 5 → 0 | 3 → 1 | 4 → 6 (11.8 of 22 dead) |
| 8 | open | 11 → 0 | 9 → 5 | 9 → 8 |
| 8 | locked | 10 → 0 | 10 → 1 | 10 → 9 |
| 12 | open | 12 → 0 | 12 → 10 | 11 → 11 |
| 12 | locked | 12 → 0 | 12 → 1 | 12 → 6 |

Play-test 52's save `sday` (28 dwarves, a squad of 13, four tries, `t1745_siege_at_the_traps`), dead of 28:

| Plan | 6 traps, before | 6 traps, now | 4 traps, now |
|---|---|---|---|
| Door open, squads far away | 0, 0, 0, 0 | 28, 27, 28, 28 | 28, 28, 28, 2 |
| Door open, soldiers behind the traps | 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 1 |
| Door locked, squads far away | 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |

- The aim "six traps with a dozen soldiers in iron hold in most tries" is met with the door open and in the save. With the door locked on level ground it is a half: the siege comes in all at once when the ram has the door down.
- Six soldiers behind eight or more traps hold less often than before. That is the traps no longer winning alone.
