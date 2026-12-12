# T-1127 — A nicer look for stairs on the graphical map

**Source:** the owner's play-test of the live game in graphics mode, 2026-12-12 ("Pass on stairs graphics - can we make it look nicer? Have a few mocks for me to look at.") · **Size:** S (once picked) · **Needs:** — · **Status:** open: tentative: C in game; B variants for the owner to compare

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

## Decisions

- 2026-12-12, the owner: "I like spiral staircase, let's tentatively go with that. But can you also make 2-3 mocks of stairs looking similar to bold flight, but for up/down version it's halved to be twice as narrow making space for downwell." Tentative pick: **C**.
- C is in the game (`art/tiles.ts` § stairs, all three looks: worked stone, wood, soil), drawn with the game's own footings and treads (smoothed stone, planks, soil) rather than the mock-up's simpler ones, and said in 23 § Graphical mode › Terrain pictures. One picture serves every camera turn (it is the same from every side) and every zoom. `test/unit/render/sprites/art/t1127-spiral-stairs.test.ts` checks it: the up stair outlined with its newel a level tall at the centre, the down stair a round hole with the tile's corners still footing, the up/down stair outlined and unlike the up.
- Round 2 mock-ups (not in the game; branch `t1127-stairs-mockups`, `test/mockups/stairs/`, `node test/mockups/stairs/run.mjs out/t1127-stairs-shots`): C as now in the game beside three B variants whose up/down stair is a half-width bold flight beside a down-well in the other half of the tile, up and down as round 1's B:
  - **B1**: the flight in the back-left half (−u), the well in front of it at the right (+u); round 1's well and lip, 1 px outline.
  - **B2**: mirrored, the well back-left and the flight in front of it at the right; a deeper, darker well with a wider, brighter near lip.
  - **B3**: as B1, the flight outlined 2 px, a shallower well (more of its steps seen) inside a worked curb lit on every side.
  Sheet: `out/t1127-stairs-shots/stairs-round2-sheet.png` in the main checkout (rows C, B1, B2, B3), each row alone in `stairs-round2-<option>.png`. Before and after C in the game: row A of round 1's sheet against row C of this one, at the same views.

## Left to do

- The owner's final pick between C and a B variant. If a B variant: redraw `art/tiles.ts` § stairs from `test/mockups/stairs/options.ts` on `t1127-stairs-mockups` (with the game's own footings), update 23 and the unit test (for B: the up stair's pixels reach a level's height and are outlined; the down well darker than its footing at its back), re-record the picture goldens with stairs.
