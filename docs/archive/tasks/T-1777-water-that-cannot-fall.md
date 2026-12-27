# T-1777 — "It is running in", said of a pond with a sound bed

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Summer 17, Year 1: "Hrolf Runebrook has dug into deep water at (80,40,z18), and it is running in." Nothing ran in. In save `f1-falsewater`, two days later, (80,40,z19) is a floor with water 7 deep, and z18 below it is dry.

The day before: "The first cavern goes on here: a hall we had not seen, by (80,40,z19)." That was true, but the view went to one square of water in rock, on the level of the dig. The hall lies on z20 and z21, and I took the line for a mistake.

## Cause

`letsDeepWaterIn` (`src/systems/terrain/api.ts`) looks at the tile above and the four beside. For the one above it does not ask whether that tile has a floor. `seeHall` gives the undiscovered tile it met, whatever that is.

## What to do

1. The tile above counts only when it is open to below: `Open`, or a stair down.
2. `CavernHallSeen` carries the dry floor tile of the hall nearest to the dig (else the tile met), and the line and the view use that.
3. A pond bed cut from below gets a line of its own, once a dig: "There is water over (80,40,z18). Its bed holds, so leave it."

## Done when

A dig under a pond's floor says that the bed holds and does not alarm. A dig that opens the bed, or cuts into a pond from the side, alarms as today. The view after "The first cavern goes on" shows the hall.
