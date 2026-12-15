# T-1233 — A laid-over panel that reaches the minimap moves the corner boxes into the middle of the map

**Closed:** 2026-12-15, in 1ecdadf4.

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

## Options

Mock-ups (2026-12-15): `reports/designs/2026-12-15-corner-boxes.html`, pictures in `reports/designs/2026-12-15-corner-boxes/`. Each picture is drawn by the game at 1920 × 1080, Interface size 1, zoom 2, from play-test 12's day-29 save. Mock-up code: branch `t-1233-look-mockups` (`test/mockups/t-1233-look/`, not for master).

What the mock-ups measured:

- At 1920 × 1080 the map view has 61 rows. A laid-over panel may take 45 (`GUI_PANEL_OVER_SHARE`), down to row 45.
- The boxes' top is the camera bar's, at row 42. The minimap and the gauge start at row 46, so only the camera bar is ever reached, and only by panels of 41–45 rows.
- A new stockpile's editor is 44 rows, so it jumps.
- The farm plot's panel is 15 rows, and 26 with the crop list open. It does not reach the boxes at this size.
- A full stockpile's panel stands beside the map. Its boxes are then at the narrower map's corner, which is the same x 1010–1320.

| Option | What | Cost |
|---|---|---|
| **A** (pick) | A laid-over panel stops two rows above the boxes, drawn into those rows (the stockpile's category grid scrolls; its settings and foot keys stay). The boxes never step left. | S: a cap in `fitOver`, the panel drawn into the cap; remove the step-left branch of `boxesArea`; one sentence in 24 § The minimap and the level gauge. Pixel-identical to now for every panel that does not reach the boxes. |
| B | The boxes stay in the corner, and the panel is drawn over them (the camera bar is hidden behind it). | XS: draw the sidebar after the boxes and drop their records under it. Hides a control; a 41–43 row panel leaves a strip of the bar showing. |
| C | The boxes live in the view's bottom-left corner, always. | S code, M churn: every graphics golden with the boxes, spec 24; shares the side with the feed's cards and the tutorial's box. |
| D | The camera bar stands beside the gauge on the minimap's bottom rows. The boxes' top drops to row 46, below any laid-over panel, and they never step left. | S: `cameraBar`'s place and the step-left branch; goldens with the camera bar change. The owner's "minimap hides" idea is moot at this size, because the minimap is never reached. |

**Pick: A.** It fixes the one case that goes wrong, where it happens, and leaves every other screen as it is. The boxes get one home on a laid-over map. D is the runner-up: just as stable, but it moves the camera bar on every screen. For the Tests section: the new stockpile's editor at 1920 × 1080 ends above row 41, and the boxes keep the bottom-right corner.

## Decision

2026-12-15 (orchestrator, a play-test finding): **A**. A panel laid over the map stops two rows above the corner boxes and is drawn within them. The boxes never move, and the step-left rule goes. The stockpile grid scrolls to its hidden rows.

## Build (branch `t-1233-build`)

- `FortressScreen.panelCap`: the rows a laid-over panel may take, down to two rows above the boxes' top (a row of map between); null when the boxes are not drawn.
- `fitOver`: a panel whose rows fit `GUI_PANEL_OVER_SHARE` but pass the cap is laid out at the cap and, from the next composition, drawn into the cap's rows (`cut`, its foot row kept blank) while it shows the same thing (`cutKey`: the panel, its zone, workshop, building or Look's subject, and the cap). Its lists then scroll as on a short window; the drawing is fitted as usual within those rows. A panel that does not pass the cap draws as before.
- `boxesArea`: the step-left branch is gone; the boxes always lay out in the view under the stock bar.
- A cut panel that draws past the cap's rows (cells or records under them: it cannot lay itself out in them, e.g. Military with a squad at 1280 × 800) stands beside the map instead while it shows the same thing (`cut.beside`).
- At 1280 × 800 the cap is 23 rows (40 at 1920 × 1080), so panels of 24–32 rows are cut there too: Orders' list and Jobs scroll; Threats, which stops drawing at its last row without scrolling, loses its last lines (the golden `gui-alert`: caverns 2 and 3). Follow-up: `T-1239-gfx-cut-panels-that-do-not-scroll.md`.
- Kept as is: a panel cut so stays laid over while it shows the same thing, even if it grows past `GUI_PANEL_OVER_SHARE` (a new stockpile filling up); it is measured again when it closes or shows another thing.
