# T-1159 — The stoop reads from behind

**Closed:** 2026-12-12, in e5226f16.

**Source:** [T-1150](T-1150-gfx-pickup-and-stairs.md) (its clips, `out/t1150-poses-shots/putdown-strip.png`) · **Size:** S · **Needs:** — · **Status:** open

## Why

The bend a dwarf makes to take a thing up or set it down is the tend pose's two frames (23 § Graphical mode › Creatures). Facing the camera it reads well: the head bowed, the hands at the floor. Seen from behind (facings 2 and 3), the pose moves the upper body one pixel down and two to the side, and the head still covers the shoulders, so a dwarf setting a barrel down with its back to the camera looks as if it stood still. A farmer tending its plot with its back turned has the same look.

## What to do

- In `poseOf` (`src/render/sprites/art/creatures-humanoid.ts`), give the tend pose seen from behind a stoop that shows: the head lower into the shoulders (a `bob` of 2 or 3 from behind), the arms reaching down past the hips. No new frames: change the two tend frames only, so the atlas's cold build does not grow.
- Look at the farmer and the put-down at zoom 2 from all four turns, before and after.

## Tests

Unit: seen from behind, the tend pose's head is at least two pixels lower than the idle's. Golden: `iso/creatures-work` moves if a dwarf there stoops facing away; re-record it and look.
