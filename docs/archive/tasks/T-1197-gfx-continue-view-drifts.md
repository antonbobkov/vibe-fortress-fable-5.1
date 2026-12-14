# T-1197 — Continue after a reload opens the graphics view two or three tiles from where the game was saved

**Closed:** 2026-12-14, in 8977d0ab.

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 4) · **Size:** S · **Needs:** none · **Status:** open

## Why

23 § Graphical mode › Camera: "a load in graphics mode opens on the centre it was saved on". `F5` then `F9` in the same page does (T-967's e2e `graphics-quick-save-load`). Saved with `F5`, the page reloaded and the game opened with Continue from the main menu, the view comes back elsewhere on the same level:

| Zoom | Saved centre | After Continue | After `F9` in the same page |
|---|---|---|---|
| 1 | 57,17,27 | 55,18,27 | 57,17,27 |
| 3 | 57,17,27 | 56,19,27 | 57,17,27 |
| 4 | 54,8,28 | 54,11,28 | — |

Seen on `pt11a-d14.deepholm` (the browser fortress of play-test 11, under `out/t-playtest-11-shots/`), 1280 × 800, graphics mode, with the log showing three hint lines when saved; pictures `u05-before-f5-z1.png` and `u06-after-continue-z1.png`. The script is `out/t-playtest-11-shots/scripts/ui2.mjs` (copy it with `lib.mjs` under the worktree, then `node ui2.mjs <zoom>` against `npx vite --mode test --host 127.0.0.1 --port 5191`).

A guess to check first: the saved camera is the glyph one (`camX`, `camY`, `z`), written back from the graphics centre with the glyph view's size at that moment; a fresh page converts it back with the glyph view's size of the first frame, before the log has its lines (or the sidebar its width), so the centre moves by half the difference.

## What to do

Make the round trip exact: save the graphics centre itself (or the glyph view's size it was written with) in the `ui` section and open on it, or convert with the grid the fortress screen will have rather than the first frame's. Keep older saves loading (no field: today's rule).

## Spec

23 § Graphical mode › Camera; `schemas/system-state.md` § UiState if a field is added.

## Tests

E2E (`test/e2e/graphics-quick-save-load.spec.ts` or a new spec): `F5`, reload, Continue, the centre equals the saved one; with hint lines in the log when saved. Unit if the conversion moves into a pure function.
