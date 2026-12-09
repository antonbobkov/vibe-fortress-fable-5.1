# T-1043 — The screenshot tool clicks and keys in graphics mode

**Closed:** 2026-12-08, in d330155a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 7 · **Size:** S · **Needs:** — · **Status:** open

Tooling only; nothing the game does changes.

## Why

The audit drove both modes through `src/app/screenshot.ts`'s `screenOfSave`, as `npm run screenshot -- --screen` does, and hit three limits:

- **`--click X,Y` misses in graphics mode.** `screenOfSave` turns the tile into a cell with the glyph camera (`game.cellCenter(tile.x - game.ui.camX, tile.y - game.ui.camY)`) and presses there; in graphics mode the iso view picks whatever tile lies under that pixel, which is another tile. A click on a building, a creature or a zone cannot be shot in graphics mode.
- **`--keys` takes the keymap's spelling only.** `Esc`, `↓`, `→` work; `Escape`, `ArrowDown`, `ArrowRight` (the DOM names a script writer reaches for, and the names the e2e specs press) are passed through unnormalised and do nothing, silently.
- **No `Ctrl`.** `Ctrl+↑`/`Ctrl+↓` (zoom), `Ctrl+←`/`Ctrl+→` (turn) and `Ctrl+Z` cannot be pressed, so the graphics camera's zoom and turn cannot be set on a `--screen` picture.

## What to do

- A click goes to the tile's point in the mode's view: the host's `mapView().screenOf({ x, y, z })` (its top centre, a few pixels down onto the floor), as device pixels, in both modes; a tile out of view is centred on first. Glyph mode's pixel is the cell centre it is today, so glyph pictures do not change.
- Keys go through `platform/input.ts`'s `normalizeKey`, so both spellings work; an unknown key name is an error (the script exits 2 and names it).
- `C-` before a key holds `Ctrl`, as `S-` holds `Shift` (`C-↑`, `C-S-↓`).
- `tooling.md` § Screenshots: the three options' new wording.

## Files

`src/app/screenshot.ts`, `scripts/screenshot.mjs`; `test/unit/t967-screenshot-graphics.test.ts` and `test/unit/t514-screenshots.test.ts` (or a new test beside them).

## Spec

`04-implementation/tooling.md` § Screenshots.

## Tests

Unit: in graphics mode a click on a workshop's tile opens the workshop's panel (the cells name it); `ArrowDown` and `↓` move the same cursor; `C-↑` steps the graphics zoom (`isoViewState().zoom`). The glyph screenshot tests pass unchanged.

## Gates

lint, typecheck, docs:check and the unit tests. Glyph goldens and world hashes unchanged; no sweep.

Run at the close: lint, typecheck, docs:check, strings:check, interface:check; vitest render, ui/graphical, golden, t967, t514 (613 passed); CI run 48239734482 green, e2e: 55 passed.
