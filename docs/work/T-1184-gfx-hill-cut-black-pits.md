# T-1184 — Where a hill rises two levels, its cut has a black pit in the first view

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 6 · **Size:** S–M · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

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
