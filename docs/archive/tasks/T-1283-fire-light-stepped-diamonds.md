# T-1283 — Fire light falls in hard tile-stepped diamonds, so the hearth's light reads as a rug

**Closed:** 2026-12-16, in 9b604867c.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 5) · **Size:** M · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

T-1183 (option B, an orchestrator pick) lays a warm pool of light round each fire. Spec 23 § Fire light keeps the light per tile (`strength × smoothstep(1 − d / reach)`, in `ISO_FIRE_LIGHT_PARTS` steps), and each floor diamond is drawn at one shade. In Silverstair's hearth hall (z26, zoom 3, day and night) the pool is a stepped stack of flat diamonds with hard edges: a bright tan centre, a ring of a darker tan, then the unlit grey, each edge a sharp tile line (`reports/audits/2026-12-16-playtest-21/hearth-light-diamonds.webp`). It reads as a patterned rug laid round the hearth, not as light falling off. The workshops' pools at z25 read the same, smaller.

The light itself is a good idea: it makes the hearth the warm centre of the hall, and the flicker on the fire is lovely. Only the falloff is too blocky.

## What to do

Mock-ups of the hearth hall and the workshop floor at zoom 2 and 3, then a pick:

- **A.** Smooth the falloff inside the tile: shade each floor diamond by its corners' light (four values, blended across the diamond) instead of one value.
- **B.** Dither the edge between two light steps (an ordered dither over two or three pixels), keeping one value a tile.
- **C.** Keep it.

## Spec

23 § Isometric view › Fire light (how a tile's light is drawn over its floor).

## Tests

Goldens of a lit hall, if a change is picked; the fire-light unit test (`t1183-fire-light.test.ts`) still holds.

## Mock-ups

`reports/designs/2026-12-16-look-fixes-1.html` § T-1283. Silverstair's hearth hall was drawn at zoom 3 and 2, and the workshops (z25) at zoom 2, by the game at 1920 × 1080. The code is on branch `t-look-1-mockups`. In both options the floor is drawn without its tile's warmth, and the light is laid over it pixel by pixel. The light at each of the diamond's four corners is the mean of the four tiles round that corner (walls left out), blended across the diamond.

- **A, smooth corners.** The fire's colour at `ISO_FIRE_LIGHT_ADD` × light, a smooth wash. The tile steps are gone.
- **B, dithered steps.** The same light held to eighths through a 4 × 4 ordered dither. It is a second texture over the patterned floors, and at zoom 3 it reads as noise.

## Decision

**Option A** (orchestrator's agent pick, 2026-12-16). It ranks first for readability: the wash reads as light and leaves the floor's own pattern clear. It fits the art, with the same warm colour and strength as now. Cost: a shaded diamond per lit floor tile, drawn into the cached flat layer, so a still frame costs nothing. The hearth's flicker glow (a hard-edged diamond, `HEARTH_GLOW_TILES`) is not changed: it is T-1183's open question.

## Progress

Done on branch `t-look-1`. A floor's fire light is worked out at its four corners (`fire-light.ts` `floorCorners`: the mean of the four tiles round each corner, walls and the map's edge left out) into `LayerTile.floorLight`; the terrain layer draws the floor unwarmed and lays a shaded diamond over it (`DiamondOp.shade`, `shadeOf`, `shadeAlpha` in `draw-list.ts`), drawn per pixel by the raster backend and blitted from a kept canvas by the canvas backend. Floors side by side share their edge's corners, so the wash has no step. A tile's light moving now also marks the chunks of the tiles beside it. No flicker added; the hearth's glow diamond is unchanged (T-1183). Spec: 23 § The cut (fire light), `graphical-mode.md`. Tests: `test/unit/render/iso/t1283-floor-light.test.ts`; `t1183-fire-light.test.ts` now reads a floor's look with its overlay. Outdoors at night the lift of the dark still steps by tile: `T-1304-fire-night-lift-smooth.md`. Screenshots: `out/t-look-1-shots/T-1283-{hearth3,hearth2,shops2}-{before,after}.png`, glyph check `glyphs-hall-{before,after}.png` (byte-identical).

Frame times in headless Chromium (Measure, suite graphics; before run 49968577588 on master's code, after run 49971888721), median ms normalised to the reference fortress's still frame: reference fortress, one item moving 2.85 → 2.70, at 4× 6.02 → 5.58, at 4× at zoom 1 7.25 → 7.15, at 4× at zoom 4 4.41 → 4.13; played fortress, still 2.08 → 2.38, at 4× 3.99 → 3.68. No change beyond the runners' spread, all far inside 16.7 ms.
