# T-1039 — Graphics: the Labors panel's column heads keep their names

**Closed:** 2026-12-08, in 0a5afa7a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 3 · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

In glyph mode each column of the Labors panel (`l`) is headed by its labor's three letters (`AnC AnT Bre But Car`). In graphics mode the head is the labor's icon alone, and its name is only in the head's tooltip (24 § Graphical interface › Graphical layouts, Labors; `drawLaborsPanel` in `ui/panels/labors.ts`). Five columns show at a time out of some thirty, the icons are 16-pixel pictures of tools and goods, and a player who turns labors on and off by the column has to hover over each head to know which labor it is (screenshot `05`). The labor manager keeps its labors' names written under their icons; the panel should too.

## What to do

- In graphics mode each head is the labor's icon in the column's first cell (over its boxes, as now) and the same three-letter head as glyph mode in the three cells after it, in the key colour; the tooltip and the click on the head stay as they are. The `…` after the last column stays.
- 24 § Graphical interface › Graphical layouts, the Labors bullet: "each column's head is its labor's icon over its boxes and its three letters beside it, the labor's name in the head's tooltip".
- Glyph mode unchanged.

## Files

`src/ui/panels/labors.ts`; `test/unit/ui/graphical/` (the panels' marks test).

## Spec

`02-systems/24-ui-and-input.md` § Graphical interface › Graphical layouts.

## Tests

Unit: in graphics mode the Labors panel's head row reads the three letters of each visible column after its icon mark, one icon per column; glyph mode's head row is unchanged. Picture golden `iso/gui-labors` moves if it shows the Labors panel (it shows the labor manager today; then it does not move).

## Gates

lint, typecheck, docs:check, the unit tests and the picture goldens. Glyph goldens and world hashes unchanged; no sweep.

## Done

In graphics mode each head is the icon and then its three letters in the key colour; tooltip and click as before. Unit `t1039-labors-heads`; `iso/gui-labors` did not move (it shows the labor manager). Gates: lint, typecheck, content:check, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (2305 tests); CI run 48246034742 green, e2e: 55 passed; world hashes unchanged.
