# T-1024 — Graphics: the Units panel's tabs show their icons

**Closed:** 2026-12-08, in 9ddd439b.

**Source:** [T-966's work file](T-966-gui-panels-rest.md) · **Size:** S · **Needs:** T-966 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-966 (closing T-1011) gave the `tabs` widget an icon (`TabSpec.icon`: in graphics mode the tab takes two cells more, its icon in the first) and `drawTab` draws it, but no tab passes one yet: the widget's users are the Units panel (T-959's file), Help (T-964's) and the embark screen (T-965's). 24 › Marks says a tab is "a raised tab with its icon".

## What to do

- The Units panel's tabs: Dwarves `icon:panel/units`, All `icon:panel/population` (or a new `icon:tab/creatures`), in graphics mode only. Check that the tab row still fits the sidebar at its narrowest with the two cells each tab gains, and that the filter field beside it moves with it.
- Help's and the embark screen's tabs, if their tasks have not given them icons.

## Tests

Unit: each tab mark carries its icon in graphics mode and none in glyph mode; a click on a tab's icon chooses it. Picture goldens `iso/gui-units` and `iso/gui-units-portraits` move, predicted.

## Decisions

- **Units**: Dwarves `icon:panel/units`, All `icon:panel/animals` (the paw). `icon:panel/population` is the same picture as `icon:panel/units` (both `dwarves` in `ui-icons.ts`), so two tabs would look alike; a new `icon:tab/creatures` is sprite art (another task's files), left as a follow-up.
- **Fit.** The tab row starts two cells into the sidebar and has 34 cells to the sidebar's edge. With icons the tabs stand a cell apart (`UI_COMPACT_SPACING`) and fit up to 99 dwarves and 999 creatures; a row that would not fit (`tabsWidth`, new in `widgets/tabs.ts`, measures it) is drawn as in glyph mode, with no icons and the usual two cells apart. The filter is on its own row under the tabs, so nothing beside the tabs moves.
- **Embark**: Dwarves `icon:panel/units`, Supplies `icon:panel/stocks`, Animals `icon:panel/animals`; the testing Items tab none. The row's layout (`tabCol`, compact or not) is worked out with the icons' cells, and the icons are used only where the row, compact at worst, still fits with its Presets button; at 80 columns (1280 px at zoom 1) it does not, so the 1280 × 800 golden `iso/gui-embark` does not move and a 100-column screen shows them.
- **Help**: no icons. The atlas has no picture for Keys, Legend or Start, and borrowing other panels' icons would mislead; left as a follow-up with the creatures icon.
- `TAB_ICON_COLS` (2) names the cells an icon adds, in `widgets/tabs.ts`.

## Goldens

`iso/gui-units` and `iso/gui-units-portraits` move (with T-973's sidebar panel). `iso/gui-embark` does not (no room at 80 columns).
