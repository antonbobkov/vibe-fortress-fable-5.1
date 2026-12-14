# T-1200 — A dwarf asleep behind the wagon shows through it as a blue-rimmed pill

**Closed:** 2026-12-14, in 7dca5ced.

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

## Mock-ups

Drawn by the game: `node test/mockups/t1200/run.mjs` on branch `t1200-mockups` (not for master) loads play-test saves (copied under `test/mockups/t1200/saves/`) headless and draws them through the raster backend. Each option is a Vite transform of `src/render/iso/layers/creatures.ts` and of the raster backend's silhouette op; the game code is unchanged. The pictures are in `out/t-gfx-looks-shots/t1200/`, and the contact sheet is `out/t-gfx-looks-shots/t1200-sheet.png` (Now, A, B, D). The scripted `pt11-a` on day 3 is shown at the wagon at 11 a.m. (zooms 1, 2 and 4: one founder napping behind it, the play-test's clip) and at 10 p.m. (zooms 2 and 4: three founders asleep behind it, one beside it). Play-test 10's scripted fortress is shown on day 36 at noon at zoom 4 (two asleep in the wagon, its finding 9).

- **Now (C, keep it).** Each hidden sleeper is a grey capsule with a blue rim. At night three of them overlap into a blue-rimmed slab across the wagon's side, and only a corner of a `z` shows.
- **A. The hidden sleeper is drawn through as itself, see-through.** Each hidden pixel takes the sleeper's own layers' colours, lit as its tile, at 0.8; the rim stays in its state colour, and its whole `z` is drawn over the wagon. At zoom 4 a head and a body show. At zoom 2 it is a smudge of skin and cloth on the wagon's planks, whose browns it shares, and it reads as if the dwarf lay on the wagon. *Cons:* it needs a new kind of silhouette (colours, not a mask) in both backends. It is the costliest option and the least clear at zoom 1–2.
- **B. No silhouette for a sleeper or a fallen creature** (the one Look shows keeps its silhouette). The wagon is clean; at zoom 4 the corner of a `z` may still peek out. *Pros:* the smallest change. A sleeper does nothing the player must watch, and Look still lists it. *Cons:* the player cannot see that anyone is behind the wagon. That includes an unconscious dwarf, whom the player may want to find.
- **D. No body for a sleeper, only its whole `z` over the wagon,** where its silhouette would have been drawn (a fallen creature: none, as B). At night three small `z`s sit on the wagon's roof: "three asleep behind this". By day one `z` sits there. They are quiet at zoom 1–2 and plain at zoom 4. *Pros:* it keeps the one thing worth knowing, someone asleep there, in the game's own sleep mark, and it never reads as a UI sticker. The cost is the silhouette op as now, drawing three lines instead of the body's pixels. *Cons:* a fallen (unconscious) creature behind a picture is not shown; if that matters, it could keep its silhouette.

**Recommendation: D.** It answers the finding ("a UI mark, not a dwarf") with the game's own sleep `z`, it reads at every zoom by day and night, and it is close to B in cost. A fallen creature should keep today's silhouette, so a wounded dwarf behind a building can still be found; that is a one-condition change from the mock-up, which drops it.

## Decision (2026-12-14, orchestrator)

**D.** No body is drawn through a picture for a sleeper, only its whole `z` over it. A fallen or unconscious creature keeps today's silhouette, so a wounded dwarf can still be found. Builder's notes under the decision: the `z` is handed to the renderer as the sleeper's silhouette frame (`fx:sleep_z`, its three strokes, at the `z`'s place, in `dwarf_asleep`, drawn whatever share is hidden), so the renderer and the backends draw it with the silhouette op they already have and nothing in them changes; the sleeper Look shows keeps its body silhouette as well, as the focus always has one.

## Progress

Built on `t-gfx-items` (`fx:sleep_z`, creatures layer); test `test/unit/render/iso/t1200-sleeper-z.test.ts`. No golden moved. Before/after: `out/t-gfx-items-shots/t1200-before-after.png`.

## Spec

23 § Graphical mode › Creatures (the silhouette sentence).

## Tests

Unit (`test/unit/render/iso/`): a sleeping dwarf behind a building draws as chosen; graphics goldens with a hidden sleeper move, glyph goldens and world hashes do not.
