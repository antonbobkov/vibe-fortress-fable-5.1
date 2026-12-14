# T-1196 — A fire's light falls on the cut rock round its hall: warm smudges on solid stone

**Closed:** 2026-12-14, in d8e6780f.

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 3) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

T-1183's pool floods a fire's level and stops at a wall, which "takes `ISO_FIRE_LIGHT_WALL` of the light of the tile before it (its faces onto the lit floor)". The light grid is right (probed on `pt11-a` day 150, level 26: the walls round the kiln and furnace hall hold 1 or 2 parts, nothing beyond them). But the wall tile's light also lifts the cut plane drawn on its top, the cross-section of solid rock, so the ring of rock round a lit hall shows warm, lighter patches in the cut, only where the light reached the ring, in uneven blocks. From above it reads as light leaking into the rock, or as dug ground that is not there.

- `pt11-a` (measure run 49238606069), day 150 at noon, the workshop hall on level 26: `out/t-playtest-11-shots/y14-d150-z1-shops-frames/000.png` (zoom 1), crop `k-light-on-cut-crop.png` (2×): halos left of the kiln, right of the forge and below the smelter; `x-kiln-wall-halo-z3-frames/000.png` (zoom 3): two warm blocks in the cut left of the kiln.

## What to do

Mock-ups first (the hall above at zooms 1 and 3), then the owner or the orchestrator picks:

- **A.** A wall's light lights its faces only: the cut plane on its top keeps the underground shade, as the rock beyond.
- **B.** Light the cut tops of the whole ring evenly (every wall tile next to a lit floor takes the same small share), so the hall has a soft even rim rather than patches.
- **C.** Keep it.

## Spec

23 § Graphical mode › The cut, Lighting (the fire light's wall sentence).

## Tests

Unit (`test/unit/render/iso/`): a wall tile beside a lit floor draws its cut top as chosen; graphics goldens with a lit hall in view move (`iso-halls`), glyph goldens and world hashes do not.

## Mock-ups

Branch `t1196-mockups` (not for master): `node test/mockups/t1196/run.mjs [outDir]` draws each option with the game's own iso renderer, `renderer.ts`'s lighting and `layers/terrain.ts`'s cut top patched as Vite loads them. Pictures in `out/t-gfx-pt11-shots/t1196/` (`t1196-<option>-<view>.png`, one labelled sheet per view, `t1196-sheet-<view>.png`); `out/t-gfx-pt11-shots/t1196-sheet.png` is the kiln at zoom 3. Views: `pt11-a` day 150 at noon, the workshop hall on level 26 at zoom 1 (`shops-z1`) and the kiln at zoom 3 (`kiln-z3`), and the played halls' hearth at zoom 2 (`hearth-z2`). In every option only the cut plane on a wall's top changes; the wall's faces onto the lit floor keep their light.

- **A, the cut keeps the rock's shade** (the cut top drawn with the lighting it would have with no fire light: the underground's shade). Pros: the cut reads as solid rock everywhere, the hall's light stops at its walls' faces, which is what the light grid says; the simplest rule (one sentence in 23, a cut top ignores the fire light). Cons: the hall's outline is the faces alone, so at zoom 1 a lit hall's edge is a little less warm than now.
- **B, an even soft rim** (every wall beside a lit floor, 8 sides, takes 1 part of light on its cut top; the rest none). Pros: the hall has a faint even warm border, no patches. Cons: at zoom 1 the rim reads as a band of dug or lit ground one tile wide round every lit room (`shops-z1`), the same misreading in a tidier shape; a second rule to keep in step with the light grid.
- **A with the lip lit** (a warm line on the cut top's edges that border a lit floor) was tried and dropped: its lines did not land on the edges at zoom 3 in the raster backend, and at zoom 1 it adds little over A.
- **Now**: warm blocks where the pool reached the ring (`k-light-on-cut-crop.png`).

**Pick: A.**

## Decision (2026-12-14, orchestrator)

**A, the cut keeps the rock's shade**: a wall's light lights its faces only; the cut plane on its top is drawn with the lighting it would have with no fire light.

## Progress

- Built: the renderer gives a cut top (`CUT_SECTION`, `CUT_UNDER_SEEN`) whose tile has fire light its steps with none (`LayerTile.cutSteps`), and the terrain layer draws the cut (and a vein's marks, and T-1194's ghost) with them and no warmth; the faces keep the light. Unit test on the played halls' hearth hall.
- `iso-halls` re-recorded (all ten views: the cut round the lit halls keeps the rock's shade). Before/after in `out/t-gfx-hill-shots/` (`t1196-sheet.png`: the kiln at zoom 3, the shops at zoom 1).
