# T-1489 — Unquiet dead C2: the Barrow Downs trait, the barrows and their goods

**Closed:** 2026-12-23, in b686672bf.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-c2) · **Size:** M · **Needs:** — · **Status:** open

## What to do

- Part C2 rules 1 to 3: the trait's roll, the mound, the chamber, the goods, the stone. Merged only with T-1490.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `bar_generated`, `bar_world`.

## Decision

Built on `t-dead-land`. Departures from the design, each for the reason given:

- The mound is 5×5 with a slope of ramps round it, not 3×3: everything beside open ground is discovered from the start, so a chamber under a 3×3 mound would have been seen.
- A barrow's place is drawn among all the places that fit, not by 40 tries at random points; where level ground runs out it may stand on a slope.
- The chamber may be cut in rock and the mound may be of the thin soil round it: tundra has its soil only in its surface floors.
- Barrows keep 14 apart, not 10, since the mounds are wider, and 16 from the map's middle, where the wagon comes to stand (the design's clearance was from the arrival edge).
- The goods are held in the barrow's record and laid when it opens, as a vault's are, so they stand on no list while it is shut.
- The weapon is any metal `weapons` row that throws nothing but the pick, which is a miner's tool.
- The arrival's note comes by an event (`BarrowsKnown`), and the note names the count alone.
- A barrow an ended fortress of the site had dug is open and empty from the start.
- The trait has no signature row: its bronze and gold are a few pieces once, not a good the site makes, and a row would lower their scarcity price.

For T-1490: `BarrowOpened { barrow, tile, centre, byId }` is emitted and nothing reacts to it; it has no announcement. `keeperId` is in the state's type, saved, and absent. The site line (`ui.site.trait.barrow_downs`) and the `regionTraits` hooks say nothing of a keeper or of the Hillfolk yet.
