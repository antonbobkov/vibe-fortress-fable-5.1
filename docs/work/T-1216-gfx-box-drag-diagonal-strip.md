# T-1216 — In graphics mode a box dragged corner to corner on the screen designates a one-tile strip

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 1) · **Size:** S · **Needs:** mock-ups, then a pick (owner or orchestrator) · **Status:** open

## Why

A new player's first act is to box some trees or a hillside. A designation box takes two world tiles as its corners (24 § Designation). On the diagonal view a drag from the top-left to the bottom-right of the screen runs along one world axis, so it makes a box one tile wide: `Chop trees 19x1 (19 tiles)`, a thin pale strip from the wagon's corner to the camera bar. To get a 14 × 14 square the player has to drag straight down the screen, which gives a diamond. Nothing says so.

- `out/playtest-12-shots/g03-chop-drag.png` (the strip while dragging; status row 3 `Chop trees 19x1 (19 tiles)`), `g03-chop-after.png`;
- `g04-chop-drag2.png`, `g04-chop-after2.png` (a vertical drag: a 14 × 14 diamond).

The preview does show the strip, so nothing is lost; but the player has to learn the trick by failing, and the first farm drag of this play-test ended under the camera bar the same way (6 tiles).

## What to do

Mock-ups first (the drag above at zoom 2, before and after), then a pick:

- **A. Teach it.** In graphics mode the designation and zone tools' foot says how a box lies (`Boxes run along the ground: drag down the screen for a square`), and the first box under 2 tiles wide shows a one-time hint.
- **B. Screen-space drag.** While the box is under 3 tiles wide and the drag is over N px both ways on the screen, take the box as the screen rectangle's diamond of world tiles (the corners the screen rectangle's left and right ends fall on). Changes what a box means; the status row shows the size as now.
- **C. Keep it** (the preview is the teaching).

## Spec

24 § Designation (the two-corner box) and `docs/01-architecture/graphical-mode.md` (input on the diagonal view); ui-screens for the designation and zones foot.

## Tests

A UI test: in graphics mode, a drag from screen (x1, y1) to (x2, y2) gives the box the pick says; a hint test for A.
