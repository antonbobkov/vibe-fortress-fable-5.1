# T-1184 — Where a hill rises two levels, its cut has a black pit in the first view

**Closed:** 2026-12-13, in 625eb3de.

**Source:** [play-test 10](../../../reports/audits/2026-12-13-playtest-10.md) § 6 · **Size:** S–M · **Needs:** nothing; option picked · **Status:** open

## Why

The first view of a new fortress is the wagon's level, and a hill beside the wagon is cut by it: 23 § The cut draws its rock as one dark hatched plane. But only the part of the hill one level tall is drawn so. Where the hill rises two levels or more, the cut level's rock is undiscovered (nothing open above it), and an undiscovered block is drawn black. So the grey plane has black holes in it, in the shape of the hill's higher ground, and they read as pits or a cave mouth.

- Seed `pt10-a` ("Hollow Home"), the default site and party: the first view at zoom 1 has a black zigzag in the middle of the hill's cut (`out/t-playtest-10-shots/e03-arrival-z2.png`, the black diamonds left of centre; `d05-fresh-z1-frames/000.png` on day 14).
- Checked tile by tile (`out/pt10-col.mjs`): every black tile is a clay wall at z 28 with a wall at z 29 over it (not discovered); every grey tile has open ground at z 29 (discovered). There is no cave there.

It is the darkest and sharpest shape in the first view, and it says something that is not true.

## What to do

Mock-ups first, then the owner picks:

- **A.** An undiscovered tile with a discovered block straight above it (the hill's body, which the player can see from above) is drawn as the cut plane, the same tone and hatching as the discovered rock round it, whatever the tile itself is. The rule reads only what is above, so it gives nothing away about the tile; black stays for the undiscovered underground.
- **B.** Every undiscovered block on a level at or above the lowest surface tile of the map is drawn as the cut plane.
- **C.** Keep the black, but draw the hill's rising ground as a faint outline over it, so it reads as "higher ground" not "a hole".

Hidden things must stay hidden: whichever rule, an undiscovered open tile (a cave) and an undiscovered rock tile look the same.

## Spec

23 § Graphical mode › The cut (undiscovered blocks).

## Tests

Unit (`test/unit/render/iso/`): on a hill two levels tall cut at its foot, the cut's tiles under the higher part draw the cut plane's picture (A); an undiscovered cave tile below the surface still draws as black. Graphics goldens with hills (`iso-*-surface*`) re-recorded and named.

## Why it happens (checked 2026-12-13)

Not a bug: the drawing follows the spec. 03 § Discovery marks every `outdoor` tile and its 26 neighbours discovered at generation, and `outdoor` is "every tile above it in the column is `open`". On a hill one level tall the cut level's rock lies under the hill's top floor, an outdoor tile, so it is discovered and drawn as the cut plane (23 § The cut, `CUT_SECTION`). Where the hill rises two levels the cut level's rock lies under more rock: the tile above it is a discovered wall (its own neighbour, the top, is outdoor), but nothing outdoor touches the cut level's tile, so it stays undiscovered, and 23 says "an undiscovered tile is a solid block in `undiscovered` with no texture and no cut hatching, on every level drawn" (`cut.ts` `CUT_UNDISCOVERED`, `layers/terrain.ts` `block`). The glyph map draws the same tiles blank. So the fix is a change of that rule, a look choice: left open for the owner's pick.

## Mock-ups

Drawn by the game itself: `node test/mockups/t1184/run.mjs` (branch `t1184-mockups`, not for master; `MOCKUP_SAVE` = play-test 10's `pt10a-d13.deepholm`, the new fortress `pt10-a` on day 14) draws the hill beside the wagon on its level (z 28) with the iso renderer at 1280 × 800, zooms 1 to 3. Each option is a Vite transform of `src/render/iso/cut.ts` and `layers/terrain.ts`; the game code is unchanged. In every option the patched tiles keep `CUT_UNDISCOVERED` (nothing on them is drawn) and take their look from the discovered block above, never from their own tile. Pictures in `out/t-gfx-heap-shots/t1184/` (`t1184-<option>-<view>.png`), one labelled sheet per zoom (`t1184-sheet-hill-z1.png`, `-pit-z2`, `-pit-z3`: Now, A, B, C, the middle 640 × 400). On day 14 a dig is designated over part of the pit, so its dashed outlines show.

- **Now.** A black zigzag in the grey cut, the sharpest shape in the view; a second small one in the hill at the top left.
- **A. The cut plane under seen rock:** an undiscovered block on the view's level with a discovered block straight above it is drawn as the cut plane in that block's material. *Pros:* both pits vanish; the rule reads only the tile above, which the player sees from the level above, so it gives nothing away (a cave under the hill's foot still looks like rock, and black stays for the underground); the designation outlines still show. *Cons:* a hill three levels tall or more would keep a black core (the block above is undiscovered too); none on this map.
- **B. The cut plane at or above the lowest surface:** every undiscovered block on the view's level at or above the map's lowest surface tile, in the material of the nearest discovered block above it. *Pros:* also covers tall hills and mountains. *Cons:* the same picture as A here; on a map with a deep valley it turns whole mountain interiors on high levels into cut plane, which reads as "known rock" where nothing is known; a scan of the map for its lowest surface.
- **C. Black, with the higher ground outlined** faintly in the rock's colour. *Pros:* no rule about what undiscovered is drawn as changes. *Cons:* the pit is as black as before; the outline is too faint to change the reading at zooms 1 and 2.

**Recommendation: A.** It removes what the player saw in the first view with the smallest, most local rule, and gives nothing away; B only if a tall-hill map shows black cores (then A's rule could look up the column, B's half).

## Progress

- 2026-12-13, branch `t-gfx-items`: option A built. `cut.ts` gives a hidden tile on the cut level's top with a discovered block straight above `CUT_UNDER_SEEN`; `terrain.ts` draws its cut plane (section) in that block's material, not black. Nothing else about the hidden tile is shown. Spec 23 and 03 say so. Tests: `t1184-hill-cut.test.ts`; `t935-renderer.test.ts`'s pocket now expects the section where a block above is known. Follow-up for the light: `T-1188-gfx-hill-cut-night-light.md`. Pictures: `out/t-gfx-items-shots/t1184-sheet-*.png`.

## Decision

2026-12-13, by the orchestrator (a play-test finding, not owner-raised): **option A**: draw the cut plane where a discovered block sits straight above, in that block's material.
