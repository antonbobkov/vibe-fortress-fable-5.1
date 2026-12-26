# T-1750 — A beast the hall was warned of does not come, and nobody says so

**Source:** [the things and monsters review](../../reports/audits/2026-12-26-things-and-monsters-review.md) · **Kind:** idea · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Read in the code, not met in play. The day a great beast is due, `beastArrives` (`src/systems/threats/beasts.ts`) looks for a tile of its edge that it can stand on and that has a way to the wagon. With none (a wall along the edge, water, a moat all round) it returns without a word: the warning has been given, the soldiers stand ready, and nothing ever comes. Only the black hound has a line for not coming, and only when its dwarf is dead.

## What to do (own pick)

1. Try the other land edges first: a wall on one side of the map should not turn a giant away.
2. With none at all, a note: "The hill giant has gone another way."

## Done when

After a warning, either the beast comes or a line says that it will not.
