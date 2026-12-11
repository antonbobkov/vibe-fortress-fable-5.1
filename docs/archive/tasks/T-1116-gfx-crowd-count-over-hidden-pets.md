# T-1116 — A crowd's count floats over pets a wall hides

**Closed:** 2026-12-10, in 57e3cb10.

**Source:** the fourth graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-4.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

23 › Graphical mode draws a count over a tile with more than three creatures (`×4`), and a silhouette over a dwarf or a hostile that the pictures in front of it hide. A pet gets no silhouette. In the play-test's late fortress four cats sat on one tile behind a cut wall at the hearth: the wall hid them whole, and the `×4` floated over the empty-looking floor beside the wall, a count of nothing. Turning the view showed the cats.

## What to do

Pick one and write it in 23 › Graphical mode:

- Give the count only to a crowd whose pictures can be seen: when every creature on the tile is hidden by at least `ISO_SILHOUETTE_MIN_HIDDEN` and none gets a silhouette, draw no count; or
- give a fortress pet a silhouette as a dwarf has, in a dim neutral colour.

## Tests

Unit: four cats on a tile behind a wall draw no count (or a silhouette each, if that is the choice); four cats in the open draw `×4` as before.

## Decisions

- The second choice: a tame animal of the fortress (rank `Tame`: pets, pasture beasts, war animals) hidden by at least `ISO_SILHOUETTE_MIN_HIDDEN` gets a silhouette as a dwarf does, in the dim neutral `text_dim`, so the cats heaped in their corner behind a wall show under their `×4`. Chosen over dropping the count: the count is drawn in the creatures layer before the renderer knows what hides the crowd, so leaving it out would mean the renderer taking back ops a layer already listed (and its redraw cache keeping them); and a silhouette tells the player where the pets lie, where no count would leave the heap invisible. The creature Look shows keeps its ring's colour, else `world_cursor`. Wild animals still have none (23 › Draw order, › Creatures).
