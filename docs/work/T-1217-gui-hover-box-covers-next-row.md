# T-1217 — A panel's hover box covers the row next to what is hovered

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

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
