# T-1849 — One by one against a raid that waits

**Closed:** 2026-12-28.

**Source:** [play-test 62](../../../reports/audits/2026-12-28-playtest-62.md), finding 2 · **Kind:** rule · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Two bandits sat on the hill above our locked door for two days. The Threats panel said "bandit raid, 2, waiting". I sent the squad to kill them: four, with bows and no armour. Vali came first and fought two of them alone. The second came an hour later, the third after three, the fourth after five. Vali died, and then Asa, our best medic. One bandit fell.

The order was my mistake: in a second try I left the door shut, and the bandits went home the next afternoon with nothing. But a squad of four ought to arrive as four.

## Cause

16 § Going together: a squad does not gather for a raider, "whose party is on its way to the hall". `src/systems/combat/muster.ts`, about line 23, asks only whether the foe belongs to a party. This party was not on its way. It sat and waited.

## Ideas

1. The squad gathers for a raider too while his party waits, camps or besieges and strikes nobody. The wait ends as now, when any foe goes for one of ours.
2. The kill order says what it is worth: "2 bandits. They wait, and go home by themselves in a day or two."

**My pick:** 1, and 2 as a line in the Threats panel, for whoever does not know that waiting helps. (T-1749 asks what to do on such a day.)

## Done when

With the save below and a kill order, no member of the squad strikes or is struck before all who are awake stand within sight of the bandits, unless the bandits come first.

## How to reproduce

`v1-bandits-door-open` in the main checkout's `out/t-playtest-62-saves/`: Autumn 18 hour 23, the door is open. [m], Active, [S-k], and click one of the two bandits at (25,46,z28).

## Decision

- Ideas 1 and 2 (the orchestrator, 2026-12-28).
- A squad with a kill order gathers for a raider while his party loiters, whether it waits at a door, camps or besieges; not while it is on its way, fights or goes home. The wait ends as it does for any prey, so it ends when the raiders see the first of the squad and go for him.
- The Threats panel says of a party that only waits: "They wait, and hope that somebody comes out. Left alone, they go home by themselves within 2 days." It is left out where another line says what they are about.

## Checked

`v1-bandits-door-open`, a kill order on the bandit at (25,46,z28), one game each way. Before, Vali fought both for some 60 ticks alone, the others came one after another, and Vali and Asa died. After, whoever comes first stops on the stair two levels under the bandits, unseen. All four stand there after 280 ticks, go up together and strike within 20 ticks of each other; Thorin died, one bandit fell and the other fled.

Not checked: open ground. There the raiders see as far as the squad does, so they may go for the first to come, and the wait is over.
