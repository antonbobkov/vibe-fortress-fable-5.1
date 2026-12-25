# T-1656 — Wave 2: the grudge book

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** M · **Needs:** T-1654 · **Status:** built

## What to do

§ 4.6, § 5.12.

## Done when

A thief's camp has the mug, and striking the line brings it home.

## Built

The rules are [27](../../02-systems/27-sorties.md) § The grudge book, the rows [places.md](../../03-content/places.md) § The grudge book. In code, under `src/systems/sorties/`: `grudge.ts` (the book: what is noted, written, struck and sold), `grudge-things.ts` (a thing as it lies there, and how it is laid down again). Under `src/ui/sorties/`: `grudge-words.ts`, `grudge-rows.ts`. The one call for a raid that is home is `SortiesSystem.settleGrudges(place, { things, won, at }, ctx)`.

Tests: `test/unit/sorties/t1656-grudge-book.test.ts`; the hall that is robbed is `robbed-hall.ts`, which switches the camps on with `SortiesSystem.wave`.

## Changed from the design

- A line is written when the party is gone, and names the nearest place of its people that somebody holds. A loss with no such place in reach writes nothing, so there is no line of a place too far to walk.
- A dwarf killed is a line only when his killer got away, and it is struck when the place is won, whoever is found there.
- Bandits sell after two years; goblins keep. An artifact is never sold.
- Small things are counted, not written; a line keeps eight things and names three.
- A raid that won, or found the place empty, brings home all of ours, whatever it weighs. One that slipped out brings nothing of ours.
- The send screen does not put what is ours first of its own accord, and there is no milestone.
- An artifact's homecoming gives the thoughts of the book beside the one it had already, not a doubled one.
- A raid of our own that leaves its dead or good kit in a cave writes a line too. This shows with the camps switched off.

## Left for others

- **T-1650, T-1655.** A sneak who gets out with the mug: the fight knows nothing of what is ours (`lostAt` names it), so `slipped_out` cannot say what came home. The camp's ground should lay it out, and `comeHome` in `road.ts` then calls `settle` with its keys.
- **T-1655.** `kin_held` has its row and its words; nothing writes it.
- **T-1657.** `beast_took` likewise.
