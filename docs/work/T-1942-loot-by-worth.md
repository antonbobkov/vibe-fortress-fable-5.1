# T-1942 — A captain's named hammer lies on the stair for two seasons

**Source:** [play-test 75](../../reports/audits/2027-01-01-playtest-75.md), save `49-au1-y3` · **Kind:** rule that surprises · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What happened

A goblin captain fell on the hall's main stair with Grubdelve, a named steel warhammer worth 2,160 ☼. Eight of the
hall's own fell beside him in fine steel: a breastplate of 1,200 ☼, mail of 900, greaves of 600. All of it lay on that
stair from Day 21 of Spring to Day 19 of Autumn. Every stockpile was full, which the log had said once for each, weeks before.

Three new stockpiles for weapons and armor, 95 tiles in all, one step from the stair, filled with leather caps, leggings
and iron axes. Grubdelve was still on the stair: goods without a home take their turn for room by their number, and the
captain's hammer had the highest. In Stocks it was "1 not recovered", and the page of artifacts did not list it at all.

Hauling then got to it on Day 26 of Autumn.

Mended in play-test 75: Stocks now says "no room in a stockpile for 1".

## Proposal

1. **A named piece first.** When room comes free (`noHomeReturns`, `takeTurns` in `src/systems/items/hauling.ts`), an
   artifact that waits for a home gets the first place that takes it. There are never more than a few, and
   `core.artifacts` knows them, so the queue need not be searched.
2. **It is on the page of artifacts.** Stocks `[2]` lists it under "Not recovered", with where it lies.
3. **Said once.** A named piece that waits for room a day after the fight is a line in the log: "Grubdelve lies at
   (47,29,z27): no stockpile has room for it. [z]".
4. Perhaps later, and to be measured: the rest of the loot by worth as well, so that steel goes before leather.

## Done when

- A named weapon that lies among forty pieces of leather is in the first stockpile with room, in a test that fails today.
- The page of artifacts shows it from the hour the foe who bore it fell.
- The cost of a tick in a hall with 3,000 goods without a home is unchanged (bench).
