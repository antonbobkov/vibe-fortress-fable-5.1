# T-1078 — The fortress's legend after retiring or losing is plain text in graphics mode

**Closed:** 2026-12-10, in e3eeece1.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

The legend screen shown at the end of a fortress (retire, or game over) is the moment a player's story is told, and in graphics mode it is a page of plain coloured text on black: no panel, no heading plate, no portraits of the notable dwarves, no icons for the deaths, kills and works it lists. Every other screen of the end flow (the confirmation, the main menu, Legends) is drawn in the stone-and-brass style, so this page looks unfinished.

- Screenshot: `out/gui/shots/1280x800/ph-menu-11-legend.png`, `out/gui/shots/1280x800/ph-menu-14-legend-entry.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load `test/fixtures/played-halls.deepholm` (main menu `[l]`, `[i]`, choose the file, `Enter`), then `Esc`, `[S-x]` Retire, `y`.

## What to do

- Give the legend page a panel and its headings the panel title style; put each notable dwarf's portrait (`portrait` mark) before their line and the log kinds' icons before deaths, kills and artifacts.
- Draw its keys as key caps, and keep every line and number the glyph page shows.

## Tests

Unit: the graphics legend has a `panel` mark and a portrait for each notable dwarf; glyph mode unchanged. A new picture golden of the legend recorded and named.

## Decisions

- The page already was a panel; what it lacked was its dressing. Its words, wrapping and cells stay glyph mode's; graphics adds the name and headings in the key colour, an iron rule after each heading and a blank row before it (the scroll counts it), the calendar's icon before each milestone with its date dim, and the log's danger or alert icon before each last word, its mark in that colour.
- The record knows a kill's doer by name alone, so the portrait is read from the name: a species when the name is a creature's id or name (an unnamed animal is named by its species), else a dwarf of that name's looks (`appearanceOf`), grown and bare-headed. The record gains no field. One cell, before the line, as the log's portraits.
- No new icon art (that is t-gui-icons' area): milestones use `icon:panel/calendar`.
- Spec: `ui-screens/menus-and-world.md` § Legend, 24 › Menus and dialogs. Golden `iso/gui-legend` added.
