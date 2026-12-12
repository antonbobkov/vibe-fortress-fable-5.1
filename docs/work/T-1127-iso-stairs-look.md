# T-1127 — A nicer look for stairs on the graphical map

**Source:** the owner's play-test of the live game in graphics mode, 2026-12-12 ("Pass on stairs graphics - can we make it look nicer? Have a few mocks for me to look at.") · **Size:** S (once picked) · **Needs:** — · **Status:** open: waiting for the owner's pick

## What is there now

`art/tiles.ts` § stairs draws `tile:stair/up`, `tile:stair/down` and `tile:stair/updown` (and their `wood` and `soil` refinements) in one 32 × 34 block frame, tinted by the material, the same picture at every camera turn:

- **up**: four nested boxes rising toward the tile's back corner, at most 0.88 of a level tall, in the floor's own grey;
- **down**: a darker diamond on the floor with faint diagonal step lines;
- **up/down**: a short flight at the back and a dark strip at the front.

On a real fortress they barely read: an up stair is a low grey lump the colour of the floor, a down stair a dark patch that looks like a shadow or a hole, and nothing says which way a stair goes. Ramps have art of their own (eight strips rising to the high side) and are not part of this.

## The options (mock-ups, not in the game)

Each option swaps only the three stair pictures (stone, wood and soil), drawn as the tile art draws (greys tinted by the material, the terrain basis, the same frame and anchor), and is shown by the game's own iso renderer and raster backend on two real saves: the played halls (level 26, zoom 1 and 2, turns 0 and 1; zoom 4 close-ups of the up stair in its shaft, a down stair and an up/down stair at turn 3) and the reference fortress's surface (a down stair beside the river, zoom 2 turn 2 and zoom 4), with each picture alone at 3× in granite, oak and loam.

- **A. As now.**
- **B. Bold flight, deep well.** Up: five solid steps across the middle of the tile, rising a whole level toward the back, each tread's nose lit, the riser half lit, the side stringer in shade, the flight outlined dark like a thing standing on the floor. Down: a square well cut into the floor, its far walls and steps going down from the near rim seen through the opening, darker the deeper, a lit near lip and a dark far one. Up/down: one flight passing through the level, down into a well at the front and up out of the floor at the back. Reads as stairs at zoom 1; up and down cannot be confused.
- **C. Spiral round a newel.** Up: a post at the centre with seven wedge treads winding up round it to a level's height, outlined. Down: a round hole with the post and the treads winding down into the dark. Up/down: the hole with the spiral rising out of it. The most "fortress" look and the same from every side, but busier, and at zoom 1 it reads as a swirl rather than as steps.
- **D. As now, outlined, with arrows.** The current pictures, the flight outlined, and a small lantern-coloured chevron at the tile's centre: `^` up, `v` down, both side by side on up/down, glowing (not darkened at night). The most explicit, the least change to the art, but a symbol on the map rather than a picture.

Comparison sheet: `out/t-stairs-workshop-ui-shots/stairs-mockups-sheet.png` in the main checkout (rows A to D), and each option alone in `stairs-option-{A,B,C,D}.png`. The mock-up code is on the branch `t-stairs-mockups` (`test/mockups/stairs/`), not in master: `node test/mockups/stairs/run.mjs <out dir>` draws the sheet again.

Recommendation: **B** (readable at zoom 1, unmistakable direction, matches the solid-block look of walls and workshops); D's arrows could be added to B later if up and down still need telling apart at a glance.

## When the owner has picked

- Redraw the picked option in `art/tiles.ts` § stairs (all three looks: worked stone, wood, soil), and say how stairs are drawn in 23 § Graphical mode › Terrain pictures.
- A unit test on the atlas that fails without it (for B: the up stair's drawn pixels reach a level's height and are outlined; the down stair's well is darker than its footing at its back).
- Picture goldens with stairs re-recorded and looked at; render goldens and world hashes unchanged.
- Before/after screenshots at the sheet's views.
