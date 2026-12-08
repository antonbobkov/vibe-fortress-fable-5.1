# T-983 — The graphical interface lights what is hovered and sinks what is pressed

**Source:** [T-957's work file](../archive/tasks/T-957-gui-painter-theme.md) · **Size:** S · **Needs:** T-957 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

24 § Graphical interface › Marks has a button "lit on hover, sunk when pressed" and "hovered rows lit". T-957's `GraphicalUiPainter` draws every mark from the frame's cells and marks alone: the app keeps no pointer cell or button state outside the screens, so nothing is lit or sunk yet. T-957 also made painting rules that 24 § Marks does not state (T-957 did not own 24).

## What to do

- `app/game.ts`: keep the pointer's cell and whether the primary button is down (from the pointer events it already routes), and hand them to `GraphicalUiPainter.draw`.
- `ui/graphical/painter.ts` and `widgets.ts`: a button, tab or row under the pointer drawn lit (the hot plate's lantern tint), a button under a pressed pointer drawn sunk (its bevel reversed, its text one pixel down).
- 24 § Graphical interface › Marks, as spec text, T-957's rules: black cells are dark stone and panel cells stone; a cell inverted to the text colour with no mark is brass; a selected row, hot button or active tab shows its words un-inverted on its plate; box-drawing lines in the border colour are iron rules with rivets at corners; a key cap's brackets are the cap; a bar's need or value fill takes the colour its cells were drawn in.

## Tests

Unit: a button under the pointer is lit, under a pressed pointer sunk, and the same button elsewhere is neither; a hovered row is lit. Every file under `test/golden/` byte-identical (the picture goldens draw with no pointer).

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`. No sweep.
