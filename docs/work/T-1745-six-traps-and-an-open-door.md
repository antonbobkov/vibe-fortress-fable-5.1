# T-1745 — Six traps and an open door still send a siege of forty home

**Source:** [play-test 52](../../reports/audits/2026-12-26-playtest-52.md), finding 1; follows [T-1727](../archive/tasks/T-1727-five-traps-send-a-siege-home.md) · **Kind:** fault, balance · **Severity:** high · **Size:** S, and a measurement · **Needs:** nothing · **Status:** open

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
