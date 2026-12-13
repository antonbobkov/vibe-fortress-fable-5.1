# T-1147 — The hover square stays on the old tile after a turn, and tracks tiles under the camera widgets

**Closed:** 2026-12-12, in f307a55f.

**Source:** [play-test 7](../../../reports/audits/2026-12-12-playtest-7.md) § 5 · **Size:** S · **Needs:** — · **Status:** open

## Why

Two cases where the hover square and status row 3 describe a tile the pointer is not on. All shots are in `out/t-playtest-7-shots/`.

- **After a turn.** A click on the camera bar's turn button (or `Ctrl+←`/`Ctrl+→`) turns the view, but the hover keeps the tile from before the turn. That tile is now somewhere else on screen, and the square is drawn there until the pointer moves (`k-sheet-hover-turn.png`, frame 3; `k-11-cb-turn-right.png`: the square on a slate wall at (512, 620), the pointer on the button at (1032, 423)). Zoom by the buttons may do the same.
- **Over the widgets.** With the pointer on the camera bar, the gauge or the minimap, the hover is the map tile hidden under the widget. Its square peeks out above the bar, and row 3 names that tile ("Open space", "Loam floor, grass") under the button's own tooltip line (`k-sheet-hover-turn.png`, frames 1 and 4).

T-1135 (zoom over the widgets) and T-1130 (panels over the clicked thing) touch the same code but cover neither case.

## What to do

- Work the hover tile out again from the last pointer position whenever the camera changes (turn, zoom, level, centre), not only on pointer moves.
- A pointer over the camera bar, the gauge or the minimap has no map hover. There is no square, and row 3 falls back to the map cursor's tile, as it does with the pointer off the map (24 § Fortress screen layout).
- Note both in 24 § The minimap and the level gauge.

## Tests

Unit (graphics, `import '@app/graphics-kit'`):

- With the pointer still, a turn moves the hover to the tile now under the pointer.
- With the pointer on a camera-bar button, there is no hover mark and row 3 is the cursor's tile.
