# T-1527 — Inspiration: the offer, the list and the dwarf's mark

**Closed:** 2026-12-23.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** M · **Needs:** T-1518, T-1525 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Task 12 of the build plan with the picks of T-1518: the offer, Units › Inspirations, the mark on an inspired dwarf in the units list and on the map, the hint, the milestone.

## Decision

Picks 3 (the page, the section, row orders A and E) and 4 (the idea over the head) of T-1518 as shown, in both display modes. The dialog of T-1525 is gone: the page of Units takes its place, and the map stays in view and the game runs beside it. Departures, a line each:

- **The key** to the section is T-1525's `[v]`, not `[S-i]`: it was there, and `[i]` has the idle filter.
- **The head** says `Inspirations: 3` with no maximum: the hall has none, each maker has its own.
- **After a yes the page stays** and counts the days the idea is held; after "not now" and "no" the list comes back, and the status row says what came of it.
- **The bench and the fuel are rows of the list** and count as missing. T-1525's star for the maker's own wish is kept, with its reason under the list.
- **At work** the section says how far the work is in percent, not the day of it: a need or an alarm stops the work, so its last day is not known.
- **The map marks the work too**: a gold glint at the maker's hands, a gold `*` in glyphs. The pick marked only the one who waits for an answer; the work was to be told from ordinary work.
- **With Reduced motion** the glyph of the dwarf has the mark's colour and does not alternate.
- **The work goes by its name**, `Making Stormfell`, in Units, Look and Jobs, and the workshop's panel says who works there and on what. The small job icon of T-1525 is kept.

The clip recorder has a scene for it, `idea` (`tooling.md` § Clips).

## Progress

Built on 2026-12-23. Tests: `test/unit/ui/t1527-inspiration-page.test.ts` (the page, its answers by key and mouse, the section, the mark after the name, Look), `test/unit/render/iso/t1527-idea-marks.test.ts` (the marks in both modes), and T-1525's lines of the log. sweep: skipped (light-testing week).
