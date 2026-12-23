# T-1490 — Unquiet dead C2: the keeper, the Hillfolk's price, the warning dialog, putting it back

**Closed:** 2026-12-23, in 6533ef77b, 15b91ad3c, ba1452d76.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-c2) · **Size:** M · **Needs:** T-1482, T-1489 · **Status:** open

## What to do

- Part C2, the rest.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- Part C2's other acceptance rows.

## Decision

Built on `t-dead-keeper`. Departures from the design, each for the reason given:

- The keeper wakes when its barrow opens, as a king's tomb's guardian does, and is not asleep under every mound from the start; it is `hostile:undead`, not `wild`. A barrow an earlier fortress dug has none.
- The goods lie forbidden when a barrow opens, and are forbidden again when it falls quiet, so no hauler robs a grave unasked. Left untouched, it falls quiet at the next sunrise.
- By day the keeper lets be who brings one of its goods back, in and out; without this the goods could not be put back while it lives.
- Its leash is strict: it turns back at the edge of its reach, and can be shot from beyond it.
- The question needs a command of its own (`ConfirmBarrow`), as the first fire's does, so that it is saved. It covers every order that cuts a tile within one of the chamber: digging the mound's side opens it, as T-1489 built it. No gives the order without those tiles.
- The dialog names the Hillfolk's bandits, prices and caravans only when the order takes them past that mark, and counts several graves in one box.
- The barrow's own log line carries the Hillfolk's standing, and the general line about it is left out. The keeper's sentence is left out when it is dead or caged.
- The amends are given once and taken back once for each barrow. A quiet keeper that is struck gets up for who struck it alone; soldiers leave it be unless told, and the threat count leaves it out.
- The keeper's death has a line (`BarrowUnkept`), and no renown.
- The mound is drawn from its own level as the ground on top of it, stone and all, in both modes, in place of the mock-up's round `barrow:mound` picture: that was drawn for a 3×3 mound on flat ground, and the land's 5×5 mound with its slopes already reads as one, the same from both levels. In glyph mode it stands on `mound_green`.
- The keeper keeps its own colour by a word of its row, `own colour`, the same as T-1486's.
- A species that leaves no corpse is no game by default (09): the keeper's row, wild and neutral, had put it on the hunters' list, though none was ever hunted.
