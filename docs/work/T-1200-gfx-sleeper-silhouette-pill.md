# T-1200 — A dwarf asleep behind the wagon shows through it as a blue-rimmed pill

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 7); first seen in play-test 10 (its finding 9, not filed) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

A creature hidden behind a taller picture is drawn through it as its silhouette (23 § Graphical mode › Creatures). A dwarf asleep on the ground behind the wagon is a lying figure, so its silhouette is a flat capsule with a blue rim, laid across the wagon's side. A grey see-through fill with no head or face, and only a corner of its `z` showing: it reads as a UI mark or a stuck sticker, not as a dwarf.

- The scripted fortress `pt11-a` (measure run 49238606069), day 3 at noon, zoom 2: `out/t-playtest-11-shots/y01-d3-wagon-z2-frames/000.png` and every frame of the clip;
- play-test 10: `out/t-playtest-10-shots/x-wagon-ring-z4-frames/000.png` (two of them, day 36).

In a new fortress the wagon is where the dwarves nap for the first days, so this is one of the first things the player sees at the wagon.

## What to do

Mock-ups first (the two pictures above at zooms 2 and 4), then the owner or the orchestrator picks:

- **A.** A lying silhouette keeps the sleeper's shape: the head end rounder and its whole `z` drawn over it, so it reads as "someone asleep behind this".
- **B.** No silhouette for a sleeper (or any lying creature): it is not doing anything the player must see through the wagon, and Look still lists it.
- **C.** Keep it.

## Spec

23 § Graphical mode › Creatures (the silhouette sentence).

## Tests

Unit (`test/unit/render/iso/`): a sleeping dwarf behind a building draws as chosen; graphics goldens with a hidden sleeper move, glyph goldens and world hashes do not.
