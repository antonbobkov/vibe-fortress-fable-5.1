# T-1942 — A captain's named hammer lies on the stair for two seasons

**Source:** [play-test 75](../../reports/audits/2027-01-01-playtest-75.md), save `49-au1-y3` · **Kind:** rule that surprises · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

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

## Progress

Built, proposals 1 to 3; proposal 4 is left (13 § Artifacts, A named piece first).

- A named piece is looked at first, has the next turn for a full stockpile, and then **keeps its place** until somebody carries it. The last is what held Grubdelve: in the save `49-au1-y3` it got a place each day and lost it again after a day, as no hauler was free. Played on from that save, it is now in a stockpile on Day 6 of Autumn.
- Stocks `[2]` has a part "Not recovered"; the log tells once of a named piece that has waited a day for room.
- **Measured**, 3,003 goods without a home and four named pieces, three runs each: 0.097, 0.104 and 0.101 ms a tick, before 0.109, 0.101 and 0.100: unchanged. (Measured before the rule that it keeps its place, which adds one look at the haul whose turn is up.)
- **Proposal 4 is left.** To value and sort 3,000 homeless goods takes 1.6 to 1.8 ms each time they are looked at again, and it changes what is hauled first in every hall, which wants a sweep.
- Tests: `test/unit/items/t1942-named-piece-first.test.ts`, `test/unit/ui/t1942-not-recovered.test.ts`.
