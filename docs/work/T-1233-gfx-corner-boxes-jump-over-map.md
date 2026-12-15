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
