# T-1491 — Unquiet dead C3: the Black Mere trait, the mere, its peat and its bodies

**Closed:** 2026-12-23, in b686672bf.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-c3) · **Size:** M · **Needs:** — · **Status:** open

## What to do

- Part C3 rules 1 and 2. Merged only with T-1492.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `mere_generated`.

## Decision

Built on `t-dead-land`. Departures from the design, each for the reason given:

- The mere's water stands at a level of its own, not the map's one water surface: sharing it would have sunk the river to the mere, or the mere into a pit, and moved every other water of the map.
- Its place is drawn among the flattest quarter of the places that fit, 20 or more from the map's middle, where the wagon comes to stand; the clearance from other water falls from 8 to 2 before the mere is given up.
- The bank is peat through its soil and starts with no grass, so the ring reads dark; bare rock in the ring takes a floor of peat too.
- The arrival's note comes by an event (`MereKnown`) and says only where the mere lies; the warning about mist is T-1492's.
- The trait has no signature row: the content check refuses `peat`, a soil the site has by its soil, and the site summary names the mere under Water instead.

For T-1492: `terrain.mere()` holds the bodies not yet given up, each its tile and find; `terrain.mereShore()` is read as it stands. The site line (`ui.site.trait.black_mere`) says nothing of the mist or the walking dead yet.
