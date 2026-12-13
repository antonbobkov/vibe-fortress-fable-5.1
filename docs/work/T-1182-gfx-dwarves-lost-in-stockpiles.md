# T-1182 — In a big stockpile the dwarves are lost among barrels their own size and colour

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 4 · **Size:** S–M · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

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
