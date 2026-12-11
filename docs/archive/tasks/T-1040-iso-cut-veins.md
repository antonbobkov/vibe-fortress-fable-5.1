# T-1040 — Graphics: ore and gem veins stand out in the cut

**Closed:** 2026-12-08, in d330155a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 4 · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

Below the surface, the glyph map draws every wall in its material's colour, so a hematite or malachite vein, a gem cluster or deepsilver is seen at a glance and dug toward. The graphical map draws the rock of the view's level as the cut: one dark plane (`CUT_COLOR`) leaning only `CUT_TINT` = 18% toward the material's colour, hatched by material class (23 § Graphical mode › The cut). At that strength soil, sand and clay read as two greys and a faint red (screenshot `06`, the reference fortress at z 26), and an ore vein is told from the stone around it only by its dotted hatching. The cut's purpose (the rock reads as one surface, what is dug stands out) holds for stone and soil; it should not hide what the player digs for.

## What to do

- The cut of a tile whose material class is `ore` or `gem` (and deepsilver, whatever its class) leans `CUT_TINT_VEIN` toward its material's colour instead of `CUT_TINT`, and draws its hatching in the material's colour lightened, so the vein shows as coloured marks on the dark plane. `CUT_TINT_VEIN` = 0.6, *unmeasured*, beside `CUT_TINT` in `render/sprites/raster.ts` (or `render/constants.ts`, where the graphical constants live; move `CUT_TINT` with it if so).
- Every other class keeps `CUT_TINT`.
- 23 § Graphical mode › The cut: one sentence, ore and gem veins lean further toward their colour so a vein reads at a glance; the constant in the constants table.

## Files

`src/render/iso/layers/terrain.ts` (the cut's tint), `src/render/sprites/raster.ts` or `src/render/constants.ts`; `test/unit/render/iso/`.

## Spec

`02-systems/23-rendering.md` § Graphical mode › The cut, and its constants table.

## Tests

Unit: the cut op of an ore wall on the view's level carries a tint `CUT_TINT_VEIN` of the way to its material's colour, a granite wall's `CUT_TINT`. The iso picture goldens move only where the cut shows ore or gem (predicted: `iso-halls*` if their level has any; list the ones that move in the commit).

## Gates

lint, typecheck, docs:check, the unit tests and `npm run golden:update -- iso-<name>` for each predicted golden, run on GitHub with the iso goldens. Glyph goldens and world hashes unchanged; no sweep.

Run at the close: lint, typecheck, docs:check, strings:check, interface:check; vitest render, ui/graphical, golden, t967, t514 (613 passed); CI run 48239734482 green, e2e: 55 passed.

At the close: no iso map golden moved, since no fixture has a discovered ore or gem tile on a view's level; gui-minimap and gui-alert moved with T-1041's Auto zoom.
