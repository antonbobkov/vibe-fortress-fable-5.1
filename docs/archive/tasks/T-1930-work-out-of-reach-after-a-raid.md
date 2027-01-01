# T-1930 — After a raid got in, work stays "out of reach" though there is a way

**Closed:** 2027-01-01.

**Source:** long halls, run 53082602539, game `bot:three-years-p1-2:1:9:c19e4afab051f149cc2b65ef5d621aa474309353` (`test/perf/long_halls.test.ts`) · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

Year 9 of one hall in ten. A raid of 20 came on day 954, got in and went home with loot; six of the hall's people died. From day 957 to day 980 the checker found some 250 jobs that stayed blocked as `unreachable` for more than a day while a way to them was open: 150 harvests, 54 hauls, 20 dead to strip, and a few each of gathering, building and burying. Nothing of the kind was found in the other nine halls, nor in this hall on other versions of the code, where no dwarf died.

That commit holds a wider rule of T-1910 that was left out since. It did not touch the retries; it only led this hall to another Year 9. The cause was not looked for.

**First step:** play the game to day 957 and see why the retry does not open these jobs: the alert, a shut door, or a failed walk that is remembered too long (`checkBlockedPaths` in `test/scenarios/invariants.ts` tells them).

## Cause

Found in the game itself, played to day 957 and on with a save each day (run 53109685024, the same hash). On day 954 sappers dug up beside the gate. The script that plays had the tiles before and behind the gate dug out and floored anew, and forbade the stair of the sappers' tunnel, the only other way in. So the hall (some 3,650 tiles) and the outside (some 1,800) were parted.

The labels of 22 do not see forbidden tiles and called the two joined. The job board told such ground apart only up to 256 tiles. So the builder of the gate's floor took a stone that lay outside, could not walk to it, gave up and took the next, for 27 days; and the jobs outside were given out and failed in turn. It was not the alert, no door, and no walk remembered too long.

A player meets it only when forbidden tiles close the one way between two large parts of the fortress. None of the 79 saves looked at from play-tests 57 to 73 holds a forbidden tile.

## What was changed

- The board tells large ground apart as well (`src/core/region-parts.ts`; 22 § Connectivity labels, *Parts*; 11 § The job record). Workers take what lies on their side, and work across is called out of reach at once.
- Hunger and thirst leave food and drink across forbidden tiles alone (10 § Eating and drinking). Before, a dwarf at critical thirst set out for the nearest barrel across again and again and did not drink the one on its own side.

## Measured

| | Before | After |
|---|---|---|
| The hall above, nine years: jobs "unreachable" with a way open | some 250 | 0 |
| Its day 955, tiles looked at for ways | 16,911,682 | 190,951 |
| Its day 955, time to play | 17.9 s | 6.8 s |
| Old save 019 (`three-years-p2-3`, Year 7), five days: such jobs | 7 | 0 |
| The same, jobs done / cancelled | 98 / 798 | 108 / 423 |

Halls without such a cut keep their hash. The halls with one, and what it does to deaths and work: [Ground cut in two](../../../reports/audits/2027-01-01-ground-cut-in-two.md). Tests: `test/unit/jobs/ground-cut-in-two.test.ts`.
