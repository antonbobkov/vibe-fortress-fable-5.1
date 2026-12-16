# T-1232 — In graphics mode a designation made while paused is not drawn until the tool is left

**Closed:** 2026-12-15, in 534fb746.

**Source:** play-test 13 (`reports/audits/2026-12-15-playtest-13.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

## Why

On the first day, paused (as a new game starts), I dragged three chop boxes over trees near the wagon. The status line said "Chop trees: 5 designated" and then "10 designated, 32 skipped", but no tree showed a mark. They were still unmarked two seconds later with the tool open (`reports/audits/2026-12-15-playtest-13/03-chop-paused-not-drawn.webp`). After one `Esc` left the tool, the green chop diamonds were there (`04-chop-drawn-after-esc.webp`). Opening another panel or letting time run also made them appear. The stairs designation behaved the same way. A new player sees that nothing happened and drags again, or thinks the drag missed.

Designation overlays are cached per chunk and rebuilt when a render-dirty event marks the chunk (`src/render/iso/layers/overlays.ts`, `overlayKey`; 23 § Performance). My guess: the event for a placed designation is delivered on the next tick, so with time paused the chunk stays clean. The overlay key changes only when the tool closes (the key includes the active tool or toggles).

## What to do

- Find what marks a chunk dirty when a designation is placed, and make it mark the chunk while the game is paused too, in the same frame as the drag's release.
- Check the same for removing a designation (`x`), for undo (`Ctrl+Z`), and for every designation kind: dig, stairs, chop, gather, smooth, traffic.

## Spec

23 § Performance (render-dirty events): say that a designation placed or removed is drawn in the next frame, whether or not time runs.

## Tests

- A renderer unit test: paused, a chop box placed through the UI. The next frame's overlay key for that chunk differs and the overlay draws the mark, with the tool still open.
- The same test for a removal.

## Progress

- 2026-12-15 (done): **no layer was stale; the marks blinked.** The paused marks (`Game.markPaused`: the command's tiles and queued events) rebuild every chunk a box, an undo (`Ctrl+Z`) or a clearing box (`Del`) touches, for every kind (each sends `tiles`; stairs too). A designation made while paused has no job yet, so 03 calls it **queued**, and 23 § Animation blinks a queued one between its tint and the bare tile on the fast clock (`FLUID_ANIM_MS` 500 ms a phase). The play-test's driver took its shots in the odd phase: in `g15b` the designations of the two earlier boxes are gone too, and so is the cursor, which blinks with them; its shot "two seconds later" is four phases on, the same phase again, and the shot after `Esc` fell in the other. A test build draws with Reduced motion, so the unit tests and the e2e never see the blink. Seen again at 1920 × 1080 in a test build with the blink switched on by hand (a forest site of `e2e-year`, a chop box of 30 trees by two clicks, paused): every mark gone in the odd phase.
- Fix: in graphics mode a queued designation's hidden phase keeps its outline (its tint, `DESIGNATION_EDGE_ALPHA`) and drops only the fill, so a still frame never shows it gone; assigned and blocked are unchanged, and so is glyph mode. 23 § Animation and § Graphical mode › Overlays say so; § Performance says an undone or cleared box shows in the next frame too.
- Tests: `t944-overlays.test.ts` (the odd phase draws the queued one's four edges; fails without the fix); `gfx-playtest-5-paused-marks.test.ts` (a box undone and one cleared while paused are gone in the next frame, as a fresh painter draws it). No golden moved (goldens draw with Reduced motion).
- Pictures: `out/t-gfx-paused-marks-shots/t1232-before-after.png` (both phases, before and after), full frames `before-3-paused-phase{0,1}.png` and `after-3-paused-phase{0,1}.png`.
