# T-1645 — Wave 0: a second, small map runs the same fight beside the hall, or the simpler way is taken

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** M · **Needs:** nothing · **Status:** open

## What to do

§ 12 wave 0 (a) to (c), § 5.5, § 11 measures 1 to 4. A pocket world of 48 x 48 x 3 on which combat, wounds and pathfinding run unchanged, computed in slices so that no tick of the hall is long, the same on every run from the same seed, and without a trace in the hall's own world, streams or hash. The three tests that would send us to frame A are in § 3.

## Done when

The measures stand in a report, and the way is chosen by them: the small map, or frame A.

## Progress

Done: the small map, its tests, its cost, the report ([a second, small map](../../../reports/audits/2026-12-25-raids-small-map.md)).

## Decision

The small map, not frame A. No system had to change, the result is always the same, the hall does not notice, and the largest fight costs 1.1 s on average and 3.7 s at the longest found.

## Changed from the design

- **The raiding party is its squads (16), not a `Party` of a new purpose `sortie` (18).** A squad on duty already does not flee, goes for what it sees and keeps a station. Turning back is a new station at the edge and the stance *hold*.
- **The holders need no new purpose for a cave or a first camp:** beasts are 18's sleeping guardians with a home, goblins a `raid` party whose goal is the middle of the camp. `garrison` is still to come with the camp's own rules.
- **Slices by ticks, not milliseconds:** two ticks of the fight in each tick of the hall, so there is nothing left to finish at the sealing tick, and a replay or a test does what the game does.
- **The hall's entity ids are kept on the small map,** so nothing is translated on the way out or back.
- **The job board rests on the small map.** Nobody there can take a job, and looking for one was up to a third of the cost. 100 fights of 100 came out the same with it at work.
- **05 is loaded too:** 13 asks it for the temperature of a thing on the ground.
