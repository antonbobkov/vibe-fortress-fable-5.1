# T-1727 — Five traps send a siege of forty home in an hour

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 1 · **Kind:** fault, balance · **Severity:** high: it is the game's biggest event, and it fell flat · **Size:** S, and a measurement · **Needs:** nothing · **Status:** open

## What was seen

Peril 3, Spring 21 of Year 3. The first siege: 40, with trollkin, a ram, a picklock, ladders, two captains and two hexers. The warning was the best of the game. They came down the stair into a corridor with two weapon traps and three stone-fall traps. These, and a sixth, had stood there since the first autumn.

- At 07:00 their morale was "steady", at 08:00 "leaving" (100 at 06:30, then 91, 52, and 20 at 08:00, read from the game by the half hour). One was dead, 39 fled. The ram never left the edge of the map.
- No dwarf of mine drew a weapon. The same from the save a second time.
- A raid of 17 in Year 2, warned as well, went the same way: two dead, 15 fled. The raid of 12 in Year 1 lost its captain to the first stone, and that was fair and funny once.

So two doors and five traps, which a hall can have in its first autumn, answer everything that comes to the gate at peril 3.

## Cause

`src/systems/threats/morale.ts`: a casualty is scaled by the party's size (`countCasualty`, × 10 / members). `shakeByTrap` is not: `MORALE_TRAP_HEARD` (11) goes off flat, once for each trap, from a party that has heard of the gateway (T-1562). Five traps are 55 of the 80 that it takes to break a party; the rest were the same traps again at `MORALE_TRAP` (3) each, also flat. The one death cost them 2.5. So a trap costs a warned party nearly four times what it costs an unwarned one, whatever its size, though the warning was meant to make them more careful.

## How to reproduce

`h1-siege` in `out/t-playtest-50-saves/` (Spring 21, Year 3): run two hours. `h1-siege-eve` is the day before.

## What to do (own pick)

1. Scale a trap's shock by the party's size as a casualty is, with a floor so that a trap is still felt.
2. Measure in the gateway arena with 12, 17 and 40, two, five and twelve traps. The number 11 was chosen there for raids, see [what the raid changes cost](../../../reports/audits/2026-12-24-raid-cost.md).
3. If a siege then only walks into the traps one by one, let it wait for its ram, which is what the ram is for.

Keep that a raid of a dozen can be beaten by a good gateway. "It was the traps. We only set it." is a fine line, once.

## Done when

A siege of 40 in the save above is still there at noon, and the hall has to do something.

## Decision

- **A trap's shock shrinks for a party of more than 25** (`MORALE_TRAP_PARTY`): 25 / members of the 11 (or the 3), never less than 1. Up to 25 members nothing changes, so a raid of a dozen can be beaten by its gateway as before, and T-1562's raid of 24 stays as it was measured. Scaling by 10 / members, as a casualty is, was measured and not taken: a warned raid of 24 then lost its fear of four traps (halls lost 2% to 23%).
- **The leader was half of the fault.** A party that had heard sent one ahead who may have been a trollkin; a trollkin takes no stair, so the siege stood at the edge of the map. Now somebody goes ahead who can go where the party goes.
- **Point 3, waiting for the ram, is not built.** The siege now lives through the traps, so its ram, its picklock and its ladders have their time where the hall gives them a way: a ram takes no stair either.
- In the save the siege comes down at 08:30, is at its lowest at 09:30 (morale 42), works at the lock, wrecks what is outside and goes home at midnight.
- Loot (+2 an item) and a dwarf felled (+5) are still flat, so a siege of 40 gets its heart back quickly. Left alone: T-842 found the same, and that making raiders lose heart sooner is not wanted.
- **Two limits.** Twelve traps in one passage still send a siege of 40 home by themselves, as five did. And soldiers alone behind the gate do not hold it: that takes marksdwarves at slits (T-842), and with four of them and five traps the siege broke in every trial.
