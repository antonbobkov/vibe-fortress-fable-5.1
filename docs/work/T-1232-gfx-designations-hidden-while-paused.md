# T-1232 — In graphics mode a designation made while paused is not drawn until the tool is left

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
