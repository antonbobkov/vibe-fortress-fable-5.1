# T-1526 — Artifacts: the item view, the gold mark, Stocks and the trade row

**Closed:** 2026-12-23.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** M · **Needs:** T-1518, T-1519 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Task 4 of the build plan with the picks of T-1518: the item view's section, the mark in both modes, Stocks › Artifacts with the ones away, the trade screen's row, the line under the raid warning and the captain's mark, the hints.

## Decision

Built: items 1 (the mark on the map and gold names in the lists), 2 (the item view), 6 (Stocks › Artifacts) and 7 (the trade rows) of the [picks](../../../reports/designs/2026-12-24-artifacts-mockups.html), of item 5 what is drawing (the star at the weapon, the captain's colours, the name tag), and the hint at the first artifact (`hint_artifact`). The captain's warning, his line in Threats and his hint are T-1523's; the offer, the idea over a dwarf and their hint T-1527's.

Departures from the picks:

- "bearers 8" counts the names an artifact keeps, eight at most: no total is stored.
- The bearer's name in "Borne by" is a link, in the value colour, as every name in a view is.
- "Borne by" has no `[b] change`: the key comes with the bearing (T-1522).
- One back on the map in a foe's hands is listed under Away, its place in the bad colour; the page had no row for it.
- One that lies under a body, a captain's own, marks the tile; the body keeps its colour.
- On the trade screen the warnings of a sale we already gave (the revenant's skull, wood for the Wildwood) win over the artifact's line, and its scarcity is in the tooltip.
- A trader's piece reads "Old work, brought Year 3 by the Mountainhome", a vault's "From a sealed vault, Year 3".

## Progress

- 2026-12-23: all of the above, in both modes. Tests: `t1526-artifact-marks`, `t1526-artifact-panels`. Fifty artifacts in one hall: 4.1 ms a frame against 4.0 for the same hall with none or with fifty plain axes in glyph mode; in graphics mode no difference in a software raster (82 ms each), too slow to show less than a millisecond. Sweep: skipped (light-testing week).

Open points:

- `trade_session.ts` greys a piece by its `no_trade` effect; when T-1525 brings the rule's reader, `refused` should ask it.
- The trade rule itself (an offer with such a piece refused by 20) is T-1525's.
