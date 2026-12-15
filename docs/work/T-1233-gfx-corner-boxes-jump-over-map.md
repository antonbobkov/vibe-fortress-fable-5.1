# T-1233 — A laid-over panel that reaches the minimap moves the corner boxes into the middle of the map

**Source:** play-test 13 (`reports/audits/2026-12-15-playtest-13.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open · look (mock-ups before a change)

## Why

At 1920 × 1080 a stockpile's editor is laid over the map (T-1222), and it reaches just below the top of the camera bar. As 24 § Fortress screen layout says, the camera bar, the level gauge and the minimap then step left of the panel. They end up in the middle of the right half of the map, at x 1010–1320. That is over the stockpile just made, by the wagon (`reports/audits/2026-12-15-playtest-13/05-tall-panel-camera-bar.webp`). The same happens with a farm plot's panel. Short panels (Build, Zones, Jobs) leave the boxes in the corner, so a few rows more or less move three boxes about 580 px across the map.

## What to do

Show mock-ups of two or three ways and let the owner pick. For example:

- **A.** A laid-over panel stops at the row above the boxes and scrolls (the boxes never move).
- **B.** A panel that would reach the boxes stands beside the map, as a tall one does (the threshold `GUI_PANEL_OVER_SHARE` takes the boxes into account).
- **C.** The boxes step left but shrink to the camera bar alone, and the minimap hides while the panel is open.

## Spec

24 § Fortress screen layout and § The minimap and the level gauge (the sentence about stepping left of the panel); 23 § Graphical mode › Layout if the rule changes.

## Tests

A UI test: the stockpile editor open at 1920 × 1080, Interface size 1. Whatever the pick, the boxes do not cover the zone that was just made (or they stay in the view's bottom right corner).

## Decision: A

The orchestrator decided A on 2026-12-15 (a play-test finding): a panel laid over the map stops two rows above the corner boxes (camera bar, level gauge, minimap) and is drawn within those rows; the boxes never move. The options and mock-ups are on branch `t-1233-look` (`reports/designs/2026-12-15-corner-boxes.html`).

## Build (branch `t-1233-build`)

- `FortressScreen.panelCap`: the rows a laid-over panel may take, down to two rows above the boxes' top (a row of map between); null when the boxes are not drawn.
- `fitOver`: a panel whose rows fit `GUI_PANEL_OVER_SHARE` but pass the cap is laid out at the cap and, from the next composition, drawn into the cap's rows (`cut`, its foot row kept blank) while it shows the same thing (`cutKey`: the panel, its zone, workshop, building or Look's subject, and the cap). Its lists then scroll as on a short window; the drawing is fitted as usual within those rows. A panel that does not pass the cap draws as before.
- `boxesArea`: the step-left branch is gone; the boxes always lay out in the view under the stock bar.
- A cut panel that draws past the cap's rows (cells or records under them: it cannot lay itself out in them, e.g. Military with a squad at 1280 × 800) stands beside the map instead while it shows the same thing (`cut.beside`).
- At 1280 × 800 the cap is 23 rows (40 at 1920 × 1080), so panels of 24–32 rows are cut there too: Orders' list and Jobs scroll; Threats, which stops drawing at its last row without scrolling, loses its last lines (the golden `gui-alert`: caverns 2 and 3). Follow-up: `T-NEW-gfx-cut-panels-that-do-not-scroll.md`.
- Kept as is: a panel cut so stays laid over while it shows the same thing, even if it grows past `GUI_PANEL_OVER_SHARE` (a new stockpile filling up); it is measured again when it closes or shows another thing.
