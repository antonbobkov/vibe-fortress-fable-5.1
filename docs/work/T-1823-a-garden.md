# T-1823 — A garden, and flowers that one can see

**Source:** [play-test 60](../../reports/audits/2026-12-27-playtest-60.md), finding 4 · **Kind:** idea · **Severity:** to decide · **Size:** S for the flowers, L for the garden · **Needs:** mock-ups for the owner before the look changes · **Status:** open

## What was seen

A player who wants a beautiful hall wants a garden, and there is none. Two beehives said "Too few flowers: 1 of 3 within 6 tiles". In the graphical view a flower is a few blue-grey pixels, close in colour to a pebble (picture 7 of the report). The hives could only be placed with the letter display, where a flower is a star. Nothing plants a flower.

## Cause

A flower is a function of the tile's place and the biome (`src/core/flowers.ts`), with no state. Graphics draw it in `src/render/iso/layers/terrain.ts`.

## Ideas

1. **Flowers that show**: three or four colours by biome and season, large enough to see at the usual zoom. While a beehive is being placed, the flowers in its reach light up.
2. **A garden**: a zone under the open sky with a tier of its own. It takes flowers that a planter sets, bushes, a bench, a statue, a path of laid stone. Dwarves sit there on a warm evening and say so; guests at a grave walk through it; the harvest fire is lit there.
3. **What it costs**: it lies outside the doors. Boars dig it up, sheep eat it, bandits sleep in it, and somebody minds each time.
4. **A garden below**: moss and pale mushrooms round a pool in a room by the cave.

**My pick:** 1 now; 2 with 3 if the owner likes it.

## How to reproduce

`s27-su9-spider-dinner` in the main checkout's `out/t-playtest-60-saves/`: a flower at (52,48,z28), beside the wagon. The hives stand by the brook and the depot.

## Mock-ups

[Flowers one can see, and a garden](../../reports/designs/2026-12-27-garden-mockups.html): A1 to A3 for the flowers, B1 to B3 for the garden. My picks: A2, B2. Waits for the owner.
