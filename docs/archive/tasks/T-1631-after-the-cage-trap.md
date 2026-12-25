# T-1631 — What to do with a full cage is hard to find, and a caged captain keeps the artifact unsaid

**Closed:** 2026-12-25.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Cage traps were my best defence. What followed a catch was the poorest part of the year.

- **The captain with Gnashpick** went into a cage on Autumn 23. The log said "The cage trap has caught a goblin captain." and no more. The breastplate stayed with him for 50 days, until I asked what had become of it. In between, one press at the trade depot would have sold him with it on.
- **To find his cage** I built three. The build menu offers "Cage, 1 caged creature (8)" and goes through them by the cage's wood, not by who sits in it. The first two held an archer and a trollkin.
- **[g] tame** on a goblin archer answers "A trainer will tame a goblin archer.", and then "Refused: that creature cannot be tamed".
- **The traps stayed spent for 61 days.** Each needs an empty cage. "Rearm trap x5, needs cage" in Jobs says so. The log says "A trap needs rearming." on the day, and not what is wanting; the raid's warning says nothing of it. An open gateway with five spent traps looks like an armed one.

## Why

Caging emits `CreatureCaged` with no look at what the creature carries; the hall's artifacts count one as held only when the captain has fallen. The building panel offers `tame` for every full cage, and the refusal comes a tick later (`TameCaged`).

## How to reproduce

`A11-raid-over` (the captain has just been caged) and `A19-captain-cage` (his cage is built) in `out/t-playtest-43-saves/`.

## What to do

1. At the catch: "The cage trap has caught a goblin captain. He wears Gnashpick still: build his cage in the hall and let him out among your soldiers, or sell him and lose it."
2. The build menu, and the trade screen, name who is in a cage.
3. No `[g]` for a creature that cannot be tamed.
4. With a raid warned of and traps spent, the warning or Threats says "5 traps at the west gate are spent: no empty cage."

## Done when

A player who reads the log knows the breastplate is there to be had, finds the captain at the first try, and knows before a raid that his traps are spent.

## Decision

2026-12-25 (orchestrator): All four.

## As built

- The line says "the captive", not "he", and "to the west" (the side of the Hearth), as gates have no names.
- `PlaceBuilding` could not name a cage, only a material, so it has a new optional `cageId`. The Build menu begins on the first full cage, one with an artifact before the others: `A11-raid-over` opens on "goblin captain (1)", with Gnashpick under it.
- Beyond the text: a trade offer with such a cage asks as for the artifact itself, and Stocks and Look name who sits in a cage and with what.
- The spent traps stand in Threats at any time, and at the end of a raid's or a siege's warning. In `A20-raid2-warned` all are set again, so nothing is said there; `A11-raid-over` says "4 cage traps to the west are spent: no empty cage. A cage trap to the west is spent: it waits for a mechanic."
