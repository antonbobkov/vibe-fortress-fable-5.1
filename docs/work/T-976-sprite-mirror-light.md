# T-976 — Mirrored facings light the wrong side

**Source:** [T-947's work file](../archive/tasks/T-947-art-furniture.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

The atlas shows facings 1 and 2 as a drawing flipped left to right (T-931's decision on facings). A flip swaps the screen's lower-left and lower-right faces, so a mirrored box shows its brighter face (+v, 0.8) on the right and its darker one (+u, 0.6) on the left: the sun moves with the camera's turn. On T-947's sheet this is plain on every furniture picture: a table seen at facing 1 is lit from the other side. For a symmetric thing (one drawing) the flip is not even needed.

## What to do

In `src/render/sprites/atlas.ts` (the atlas core): either draw every facing (four drawings, no mirrors) for sprites that ask for it, or let a `facings: 1` sprite be shown unflipped in every facing, or re-light mirrored frames by swapping the two side shades. Choose by the atlas's bytes (T-947's 61 sprites use 260 frames on one page) and 23 › Animation and facings' "two drawn and two mirrored"; amend 23 if the rule changes.

## Tests

A box sprite shown at facings 0 and 1 has its lighter side face on the same screen side.
