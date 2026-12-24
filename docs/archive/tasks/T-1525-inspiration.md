# T-1525 — Inspiration: the idea, the answer and the work

**Closed:** 2026-12-23.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** T-1519 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Part F's rules whole (tasks 10 and 11 of the build plan): the season's roll, the design, the needs, the offer, the answer, both clocks, the kept materials, the job at the bench, the quality, the thoughts, the events and their log lines. A plain dialog for the answer, so that it can be played before its look (T-1527).


## Decision

Built as part F of the design, with these departures, each the simpler or the clearer rule:

- **More than one missing line.** The dwarf's own line goes first, then the heart becomes one cut gem of any kind, then the material is drawn again among those the hall has, then the heart goes. With still more, nobody is inspired and nobody rests.
- **Fuel and the bench** are shown with the needs but are not counted as missing lines: an idea may come before there is a forge, and the offer says so in the alert colour.
- **The job** has priority 3, not 6: a job does not age, so at 6 it could wait behind every order of the usual 5 for as long as there are any. It has no labor and no skill, so it takes as long at any level and is open to its maker alone.
- **The hold clock stops once the work has begun**, so a work half done is never lost to the calendar.
- **The bench**: a craft in hand there is finished first; one nobody has taken up is let go. An order that waits for a bench taken so says "after Stormfell".
- **The quality** uses the maker's level when the work ends. What the offer shows is by the level now.
- **Runesmithing** lists seven woods, not oak alone, so that a hall in a birch country has staffs too.
- **Keys**: `[v]` in Units, not `I`: the list, and `Enter` for the dialog. A no asks first.
- **Two events more** than the groundwork's table names: `InspirationWaiting` (a week before an offer lapses, a month before a hold does, with what is missing) and `InspirationReady`. Without them a player hears nothing between the yes and the end.
- **The words** use no pronoun, so "(her own)" is a starred line with its reason below.
- **Artifacts** are never a need's goods, and a recipe the hall has yet to study may still be the idea of a dwarf that has the skill.
- The milestone is `m_inspired_work`.

## Progress

Built and tested on 2026-12-23: `test/unit/dwarves/t1525-inspiration.test.ts` (14: the rules, one idea from the roll to the finished artifact, a save in each state) and `test/unit/ui/t1525-inspiration-ui.test.ts` (6). The finished look of the list and the dialog is T-1527's.

Every number of the feature is unmeasured: how often ideas come, how many are answered, and how often a hold runs out.
