# T-1125 — Graphics layouts over the large-text grid (52 to 60 columns)

**Closed:** 2026-12-12.

**Source:** T-1117 (graphics mode keeps a large-text grid of `GRAPHICS_MIN_VIEW_COLS` × `GRAPHICS_MIN_VIEW_ROWS`, 52 × 26, at an Interface size above the window's fit; [the play-test](../../../reports/audits/2026-12-10-graphics-playtest-5.md) § 3) · **Size:** M · **Needs:** — · **Status:** open

## Why

Interface size 1.5 on a laptop window (1280 × 800, 1366 × 768) now draws 53 to 56 columns of 24 px cells. Every screen fits, but the layouts were drawn for 80 columns:

- The status bar's first row is cut with `»` after `z 32`: the speed field (and its pause button) is gone, and nothing says how to see it.
- With a panel open the sidebar keeps its 36 columns, leaving a map view of 17, which the minimap and the level gauge almost fill.
- The Settings hint ("Auto: a larger cell on a large window. A fixed zoom keeps the old look.") and the New world screen's title are cut.

## What to do

- Below 80 columns, let the status bar's first row drop its words before its fields (the date as `1 Spr Y1`, the weather as its icon alone) so the speed always shows; or wrap it onto the key bar's row.
- Below 80 columns, hide the minimap and the gauge while a panel is open, or narrow the sidebar to what the map leaves (at least 32 columns).
- Wrap the Settings hint over two rows; keep New world's title on its panel's edge.
- Decide each in 24 § Graphical interface › Graphical layouts.

## Tests

Unit at 53 × 26 cells (graphics, 1280 × 640 at 1.5): the status row shows the speed; with Units open the map view shows a strip of map past the minimap; the Settings hint is whole.

## Done

- Status row 1 below 80 columns: the short date (`1 Spr Y1`), the weather as its icon, then `♥` alone, each word whole in its tooltip; the speed always shows from 52 columns.
- Below 80 columns with a panel open, the minimap, the level gauge and the camera bar are not drawn; the map view is all map.
- Settings: the hint and the shown line wrap; the keybinding editor keeps a 16-cell key column and wraps its footer.
- New world: its title was not cut (it sits on row 0 as at 80 columns); the seed keys were, and now stand beside Generate.
- Found on the walk at 52, 56 and 60 columns and fixed: Load's buttons (two rows), the labor manager's keys (flowed), the trade session's keys (two rows), and the embark screen (tabs under the title, narrower party list, attributes two to a row, rename and reroll on their own row, find under the skills' rule, supplies' groups under the filter, three-row notes, two-row keys, budget on the footer's rule). Every layout at 80 columns and wider is unchanged.
