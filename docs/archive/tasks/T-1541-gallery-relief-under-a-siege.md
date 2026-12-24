# T-1541 — A marksdwarf parches in the script's locked gallery while a siege stands by

**Closed:** 2026-12-24, in e0fb632a5.

**Source:** the sweep of T-1537 (run 51543886056, `three-years-p2-3` at shift 0) · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A siege of 32 stood beside the gate from day 249 to 254. The script keeps the gallery's hatch locked while a hostile is within `GALLERY_HATCH_REACH` (6) tiles, relief or no relief (T-1466). The last marksdwarf in the room was past his hold mark for thirst from tick 299600, at 100 from 302000, and was let down at 304000 (trace: run 51554524949). He died of an infection on day 258. The invariant `dwarf.frozen-2d` turns that seed's job red, in this sweep and in any that plays the same dice.

## What to do

A careful player lets him down for the minute it takes. The room was shut all the while (`galleryShut`), and the danger T-1466 met was a ladder over its wall. So: give relief with a hostile near while the room is shut, no ladder stands at it and no hostile is in it, and lock the hatch behind him. It moves the sweeps, so it wants a paired one.

## Done when

No marksdwarf stands parched in the gallery, and `p4-4` at shift 100, T-1466's case, still loses nobody by the stair.

## Decision

As proposed, in `keepGalleryHatch` (`test/scenarios/three_years_army.ts`). With a hostile near, a marksdwarf past his hold mark is let down while every wall and slit of the room stands, no ladder stands, lies or is being raised at it, and no hostile, seen or not, is in it. The hatch locks as soon as nobody in the room needs it, without the `GALLERY_HATCH_TICKS` (600) it stays open in peace, so he is locked out below until the foe has gone. A ladder takes an hour to raise and the script looks every 20 ticks, so an open hatch is locked before anyone can climb in.

## Measured

- Sweep 51569872893 (with T-1547; figures there): all 80 jobs green, `three-years-p2-3` at shift 0 among them. That timeline moved, so the test (`test/unit/t898-gallery-shut.test.ts`) and not the seed shows the relief itself.
- `three-years-p4-4` at shift 100, traced over days 136 to 336 (run 51579661812): one siege and four raids came while the gallery stood. Ladders went up at the gallery's own wall on days 266 and 315, with the hatch locked, and were pushed down. In the hourly samples no raider stood in the room or on the stair once the hatch was built; those who got below stood in the gate's shaft. Nobody died on the hall level. 19 deaths in the run, 30 in the base.
