# T-1182 — In a big stockpile the dwarves are lost among barrels their own size and colour

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 4 · **Size:** S–M · **Needs:** nothing; option picked · **Status:** open

## Why

A barrel, a bin and a block are drawn about as tall as a dwarf, and in the browns and greys most dwarves wear. A stockpile puts one on every tile. So a dwarf walking through a stockpile is one more brown shape in a grid of them:

- **Reference fortress, zoom 3, following Dain Wolfcrown** through the stockpiles by the farms: he is the brown shape in the middle and takes a moment to find even when you know (`out/t-playtest-10-shots/d06-ref-dain-frames/050.png`).
- **Zoom 2** over the same field: a dozen dwarves walk there, and in a still frame they are hard to count (`c11-ref-farms-frames/020.png`, `m-heap-now-stock-frames/000.png`).
- **Zoom 1**: the reference fortress's surface is a carpet of barrels from edge to edge; the workshops and the dwarves are lost in it (`c07-ref-shops-z1-frames/010.png`).

The grey heap behind every pile (T-NEW `gfx-grey-heap-on-every-pile`) makes this worse, and its option A helps (`m-heap-A-stock-frames/000.png`), but the dwarves are still the same size and tone as the goods.

## What to do

Mock-ups first (with and without the heap change), then the owner picks:

- **A.** A soft dark ground shadow under every creature (an ellipse at about a third alpha), so a standing figure separates from the goods round it.
- **B.** Containers and goods on a stockpile tile drawn smaller (about two thirds of their height), so the dwarves stand a head above them.
- **C.** A light rim on dwarves, as dark-coloured creatures already have (`CREATURE_RIM_LUMINANCE`), for every dwarf at zoom 1 and 2.

## Spec

23 § Graphical mode › Creatures (A, C) or › Items (B); tuning constants for the shadow's or the scale's size.

## Tests

Unit (`test/unit/render/iso/`): a dwarf draws its shadow (A) or rim (C) under or round it; a barrel on a stockpile tile draws at the smaller scale (B). Graphics goldens re-recorded and named.

## Mock-ups

Drawn by the game itself: `node test/mockups/t1182/run.mjs` on branch `t1182-mockups` (mock-up code, not for master). Each option is a Vite transform of the creature layer and/or the items layer; the game code is unchanged. The pictures are in `out/t-gfx-poses-shots/t1182/` (not committed): `sheet.png` shows Now and A to D side by side, one row per scene, each a still of a clip (`<option>-<row>.png` are the APNG clips). All four scenes are the reference fortress: following Dain Wolfcrown through the stockpiles by the farms (zoom 3, the play-test's `d06` view), the stockpile field with a dozen dwarves at zooms 3 and 1, and the workshops with their stockpiles at zoom 1. The grey heap behind every pile (T-1179) is left as it is on master; T-1179 is being changed on another branch, so the mock-ups show only this task's part.

- **Now.** A dwarf is the height and the browns of the barrels, bins and blocks round it.
- **A, ground shadow.** Two filled dark diamonds under every creature's feet (16 × 8 and 11 × 5 px, black at 0.3 each; smaller for a small creature), not under one lying or asleep. *Pros:* nothing else in a stockpile has a shadow, so a standing figure is set apart, most at zoom 3; cheap (two diamond ops a creature). *Cons:* the shadow is mostly hidden by the barrel in front on a full stockpile; at zoom 1 it is a pixel or two.
- **B, goods darker.** Every item picture on the floor drawn at 0.66 of its colour. *Pros:* the strongest change at zoom 1: the stockpile becomes a dark carpet and the dwarves' clothes and hair show as bright dots on it; no creature art changes. *Cons:* every item everywhere is darker, so goods and dropped tools read less well (a real fix would limit it to stockpile tiles, or draw the containers darker in their art); the grey heap darkens with them.
- **C, light rim on dwarves.** Every dwarf's body layers rimmed as a dark creature is now, the edge lifted 0.6 of the way toward `text`. *Pros:* no change to anything else; the dwarf keeps its own colours. *Cons:* the weakest: at zoom 3 the rim is a thin lighter edge, at zoom 1 it is lost; a light dwarf on light goods gains nothing.
- **D, A and B (recommended).** The shadow under the creatures and the goods a step darker. *Pros:* B carries zoom 1 and A adds to it at zooms 2–4; both are small changes in the layers, no new art. *Cons:* B's cost to every item's look (above).

**Recommendation: D**, with B limited to the items on stockpile tiles. Drawing the goods smaller (the work file's B) was not mocked up: the sprite op draws a frame at its size, so it needs a second, smaller set of item pictures; darker is the cheap form of the same idea. If only one: B for zoom 1, A for close views.

## Progress

- 2026-12-13: mock-ups made (`t1182-mockups`, sheet in `out/t-gfx-poses-shots/t1182/sheet.png`); branch `t-gfx-poses` CI run 49136602467 green. Waiting for the owner's pick. Next: implement the pick (a shadow in `creatures.ts`'s `drawOne` before the ring; a darker tint for stockpile tiles' items in `items.ts`'s `push`), tuning constants in `render/constants.ts`, the tests above.

## Decision

2026-12-13, by the orchestrator (a play-test finding, not owner-raised): **option D**: a soft ground shadow under every creature, and goods drawn a step darker, on stockpile tiles only (not every item).
