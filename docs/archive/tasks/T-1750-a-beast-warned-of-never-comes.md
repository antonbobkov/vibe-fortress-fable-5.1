# T-1750 — A beast the hall was warned of does not come, and nobody says so

**Closed:** 2026-12-26.

**Source:** [the things and monsters review](../../../reports/audits/2026-12-26-things-and-monsters-review.md) · **Kind:** idea · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Read in the code, not met in play. The day a great beast is due, `beastArrives` (`src/systems/threats/beasts.ts`) looks for a tile of its edge that it can stand on and that has a way to the wagon. With none (a wall along the edge, water, a moat all round) it returns without a word: the warning has been given, the soldiers stand ready, and nothing ever comes. Only the black hound has a line for not coming, and only when its dwarf is dead.

## What to do (own pick)

1. Try the other land edges first: a wall on one side of the map should not turn a giant away.
2. With none at all, a note: "The hill giant has gone another way."

## Done when

After a warning, either the beast comes or a line says that it will not.

## What was done (2026-12-26)

`beastArrives` takes the edge from which the beast gets nearest to the wagon, its own first (`gapToWagon`, `threats/way.ts`); the arrival names the edge it came by. With no tile to stand on along any edge: `BeastCalledOff { why: no_way }` and "The hill giant has gone another way. It found no way to us from any side." A ring of wall well inside the map changes nothing: the beast comes to it and stands before it, as before. Test: `test/unit/threats/t1750-another-way.test.ts`.
