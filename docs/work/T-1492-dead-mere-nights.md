# T-1492 — Unquiet dead C3: mist nights, the drowned, bog bodies, the quiet mere

**Source:** [the unquiet dead, detailed](../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-c3) · **Size:** M · **Needs:** T-1482, T-1485, T-1491 · **Status:** in progress

## What to do

- Part C3, the rest.

The decisions that bind every part are in [T-1480](T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- Part C3's other acceptance rows.

## Decision

Where the build departs from the design page:

- The warning names "the shore around (x,y,z)", the mere's middle, and not one shore tile: the drowned come out all round it.
- A mere that is all ice at the warning's dusk is not announced: the night waits a day at a time until it is open. One that freezes after the warning passes with its line, and the next night is drawn; no body comes up.
- The line for a night with no way out is told at dusk, in the present: "Mist lies on the mere, and nothing finds a way out." The mere still gives up a body at that dawn.
- A bog body that walked goes to the end of the mere's list and comes up again without a find.
- One sold, or destroyed any other way, is gone. The quiet then has a line of its own, and its thought needs at least one buried.
- A party of the risen dead ends without `RaidEnded`, the restless dead's too: no "driven off" line, thought or milestone each dawn. The drowned's dawn is one counted line.
- The dead that dawn destroys draw in their own row's colour in glyphs, the restless dead too (gray, not the hostile red). The red ring stays in graphics.
- In graphics the mist over the water is laid on the surface, blended from the tiles' corners; the bank has the fog's puffs. Puffs over the raised water left the tiles showing.
- In glyphs the night's haze is a tint of every cell alike, ground and glyph, with no `░`; the wisps are the warning evening's alone.
- A bog body draws in graphics as one of the drowned lying down, and has a picture of its own for lists. Only a stockpile of everything takes it.
- The days of warning are the risings row's `warned`; there is no constant for them.
- The Threats panel also tells a still mere's count and the quiet one's.

- 09's default huntable species take every timid or neutral row of the wild faction, so the drowned's row joins the restless dead's there. It does nothing (the dead stand up as `hostile:undead`, and only the wild are quarry), but the list is saved: the flat-test world hashes and T-848's are re-recorded for that one number.

## Progress

- Built with its spec, lines, looks and test (`test/unit/threats/t1492-mist-nights.test.ts`). Pictures at 1920 × 1080 in `out/t-dead-mere-nights-shots/`.
