# T-1217 — A panel's hover box covers the row next to what is hovered

**Closed:** 2026-12-15, in ce2b1ea8.

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** done (branch t-pt12-ui)

## Why

In the side panel at 1920 × 1080 the hover box of a button or a card is drawn on the row next to it, over other controls, so what the player wants to read or click next is hidden while the pointer rests:

- The stockpile category grid: hovering a category draws its box over the category row above it (`out/playtest-12-shots/g14c-hover-ammo.png` against `g14b-stockpile-moved.png`).
- A workshop's recipe cards: the hover line of one card (`• Buckler · 1 log`) lies over the card above it, the `Wooden bolts` card (`g31-carpenter-panel.png`).
- The Animals panel: the close button's box `Close the panel` lies over the tab row and hides `2 Wild (1)`, the tab a beast hint sends the player to (`g48-notices.png`, crop `k-close-hover-over-tab.png`).

## What to do

Place a panel hover box where it covers no other control: at the panel's foot (the status line it already has), or beside the hovered thing on the side away from other rows, never over a tab row or a card. T-1131 placed the map's boxes above the bars; this is the panels' own case.

## Spec

24 § Hover (the hover box) and the panels' ui-screens.

## Tests

UI tests: hover the close button of a panel with tabs, a stockpile category and a recipe card; the next row's text is still drawn.

## Decision (orchestrator, 2026-12-14)

a hover box is placed beside its control on the side with room (prefer left of the panel's controls / above), never over a control of the same panel; a close button's box goes below-left.

## Progress (2026-12-14, branch t-pt12-ui)

Done.

- `drawTooltip` (`src/ui/widgets/label.ts`) takes the open panel's rectangle: a box for a cell of the panel stands left of the panel, over the map under the stock bar, at the hovered row (the close button's on the row under it), wrapped to the columns left of the panel. Elsewhere the box keeps the row above (below on the top rows). Both modes.
- 24 § Hover says so.
- Test `test/unit/ui/graphical/t1217-gui-hover-box-covers-next-row.test.ts` (the unit rule in both modes, a long caption, a cell off the panel; at 1920×1080 the Animals panel's close button and a carpenter's recipe card: the box is left of the panel and the panel's text is drawn whole). The two 1920×1080 tests fail on the old call site.
- Shots: `out/t-pt12-ui-shots/before-2a-hover-recipe.png`, `before-2b-hover-close.png`, `after-2a-hover-recipe.png`, `after-2b-hover-close.png`.
