# T-1222 — At 1920 × 1080 the side panel takes 45% of the screen and is mostly empty

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 7) · **Size:** M · **Needs:** mock-ups, then a look decision (owner) · **Status:** open

## Why

In graphics mode at 1920 × 1080 every panel opens 850 px wide (x 1060–1910), and the map shrinks to the left 55%, with the camera bar, gauge and minimap moved in over it. Most panels fill a few rows at the top: Designate 11 rows (`out/playtest-12-shots/g01-dig-menu.png`, `g40-wagon-sleepers-z4.png`), Military 7 (`g47-military.png`), the Animals Wild tab 1 (`g49-wild-tab.png`), the Stocks list half (`g44-stocks-s.png`), a tile's Look a line. The map is what the player is working on (a box to drag, a place to build), and it loses half its width to dark panel.

## What to do

Mock-ups at 1920 × 1080 of three panels (Designate, Build, a workshop), then the owner picks:

- **A.** A narrower panel in graphics mode (for example 30 columns), the map keeping the rest.
- **B.** The panel sized to its content, up to today's width, over the map (the map not shrunk), with the map's widgets kept clear of it.
- **C.** Keep it.

## Spec

24 § Layout (the sidebar's width) and `docs/01-architecture/graphical-mode.md` (the panel in graphics mode).

## Tests

UI layout tests at 1920 × 1080 for the pick.
