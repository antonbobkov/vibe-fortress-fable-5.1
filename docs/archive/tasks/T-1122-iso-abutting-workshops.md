# T-1122 — Make abutting workshops read as separate, flat buildings on the graphical map

**Closed:** 2026-12-10, in HEAD.

**Source:** the owner's question on a frame of the graphical map, 2026-12-10 ("doesn't it look like workshops overlap in an odd way?"; then "maybe that's just an illusion") · **Size:** S · **Status:** closed (the owner kept the current look, option A)

## The frame

The surface workshops of `played-fortress` after 770 ticks, the clip scene `raid` centred on (47, 87, 27) at zoom 2, 560 × 280, **turn 1** (the daily clip `raid` is turn 3). The owner's picture is this view a few frames later; the same frame is reproduced exactly with only the raiders moved.

## Diagnosis: nothing is drawn wrong; it is an illusion made of three real things

The footprints in the save (level 27, all 3 × 3, orientation 0, built):

| Workshop | x | y | Touches |
|---|---|---|---|
| mason | 39–41 | 87–89 | still (flush along a whole side) |
| mechanic | 43–45 | 87–89 | carpenter (two tiles of a side, offset one tile) |
| craftdwarf | 49–51 | 87–89 | kitchen (two tiles of a side, offset one tile) |
| kitchen | 52–54 | 86–88 | craftdwarf |
| still | 39–41 | 90–92 | mason, carpenter (flush) |
| carpenter | 42–44 | 90–92 | still, mechanic; the wagon at one corner |
| wagon | 45–47 | 93–95 | carpenter at one corner |

No footprints overlap. The strip in the owner's picture is the craftdwarf's workshop (upper) and the kitchen (lower left). Checked one by one:

1. **The staircase is real.** The kitchen sits one tile further to the north than the craftdwarf, so the two share two tiles of an edge and their outline steps by a tile. The same holds for the mechanic and the carpenter.
2. **The two floors are at one height and drawn in order.** Both are the same slab (a whole-footprint floor 0.07 of a thing's height, about one pixel at zoom 1, two at zoom 2, with an outline), drawn tile by tile in painter's order; outlined footprints laid over the frame match the floors, and nothing of one workshop is drawn over a tile of the other that stands in front of it.
3. **The "raised slab with a dark front face" is the craftdwarf's goods shelf.** The workshop art puts its tall props (the shelf of goods, the kitchen's hearth and chimney, racks and frames) along the drawing's back edges. A workshop is shown as drawn at one quarter turn of the camera, turned a half turn at the opposite one, and mirrored at the two others (23 › Buildings). At turn 1 the craftdwarf is shown as the mirror of the half turn, so its shelf, a full thing tall, stands along its near edge with its plain dark back to the camera, beside the lower kitchen floor. That dark band, with the floor behind it, reads as the thick front face of a platform, and the kitchen floor next to it reads as lower. The same happens to every workshop at two of the four turns (1 and 2 for orientation 0); at turns 0 and 3 the tall props stand at the back and the strip reads flat.
4. **Two floors of one material merge.** The craftdwarf and the kitchen are both wooden, so their floors are the same colour and pattern; the only line between them is the two floors' one-pixel outlines, which at zoom 2 read as one more seam of the flagstones.
5. **The pale trees stand on the grass next to the workshops** (e.g. (48, 88), beside the craftdwarf's tile (49, 88)). The tree stands just behind the floor's far edge, and its tall crown rises over that edge on screen, as every tall thing behind a building does; its trunk is on its own tile. Nothing to fix there.

Images (before, in the main checkout's `out/t-iso-workshop-overlap-shots/`): `before-turn{0,1,2,3}.png`, and `before-turn1-annotated.png` at 2× with the footprints outlined (red the craftdwarf, cyan the kitchen).

## The looks proposed (mock-ups, not yet in the game)

Mock-ups at the owner's framing (turn 1, shown 2×), rendered from throwaway patches that were reverted, in `out/t-iso-workshop-overlap-shots/` (`A-current.png`, `B-seam.png`, `C-props-at-back.png`, `D-seam-and-props-at-back.png`, `comparison-sheet.png`, whose bottom row is A and D at turn 2):

- **A. As now.**
- **B. A seam of ground between buildings.** Each workshop floor stops 0.14 of a tile inside its footprint (now 0.02), so a thin strip of ground and both outlines show where two workshops meet. Trade-off: a workshop looks a little smaller; a strip shows also against walls and other buildings. One number in the art.
- **C. Tall props always at the back.** Workshops are shown as drawn or as its mirror only (never the half turn), so the shelves, hearths and racks always stand on the far edges and the floor in front stays open. Trade-off: turning the camera rearranges a workshop's props (the kitchen's chimney moves to another world corner), and a tall prop at the back hides a creature just behind the workshop more often (silhouetted, as now); the work tile, at the centre, is unchanged. A one-line change of the facing table; workshop pictures at two turns change.
- **D. B and C together.**

Recommendation: D (C does most of the work; B makes two workshops of one material read as two).

## When the owner has picked

- Make the change, record it in 23 › Buildings (the facing rule, the floor's inset), and add a unit test that fails without it (for C: no workshop is drawn at the half-turn facing; for B: the floor's inset).
- Graphics goldens with workshops at the changed turns re-recorded, and looked at; render goldens and world hashes unchanged.
- Before/after screenshots at the owner's framing and a short clip for the daily page.

## Decision

The owner, 2026-12-10: "let's keep option A for now and revisit if things are odd again." No change to the look; the diagnosis and mock-ups stay here for a later look (mock-up renders were in the session scratchpad, not kept in the repo).
