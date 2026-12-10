# T-1073 — Spent arrows on a blood stain read as a fallen body

**Source:** T-1067 (the graphics play-test of 2026-12-10, [report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The "red smear with a stick" the play-test took for a fallen dwarf (`out/t-gfx-playtest-shots/pf-raid-zoom4-frames/080.png`, `pf-raid-close-frames/080.png`) is spent arrows lying on a blood stain, no body on the tile. At zoom 3 and 4 the arrow's long shaft on the red stain reads as a body and its weapon, and the player looks for a casualty that is not there.

## What to do

- Draw a spent arrow or bolt on the ground small and plainly an arrow (a thin shaft with its fletching, at an angle by tile hash), and let the stain show past it, so it never reads as a lying figure.

## Tests

Unit: the ground picture of a spent arrow is at most a few pixels wide across its shaft and draws its fletching. A graphics golden with arrows on the ground re-recorded and named.
