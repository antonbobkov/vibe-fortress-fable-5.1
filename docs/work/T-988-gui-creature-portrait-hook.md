# T-988 — The creature view's portrait is T-959's bust

**Source:** [T-960's work file](../archive/tasks/T-960-gui-creature-view.md) · **Size:** S · **Needs:** T-959, T-960 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-960 gives a creature's view in Look a `portrait` mark over the 4 × 2 cells at its top left (24 § Graphical interface › Graphical layouts). T-959's `ui/graphical/portraits.ts` was not on T-960's base, so T-957's placeholder draws that mark: an iron frame, with the species' glyph that `CreatureGraphics.portrait` (`src/ui/panels/look-dwarf.ts`) writes in the frame's second cell.

## What to do

- Once T-959 has merged, check that the painter draws T-959's bust for the creature view's `portrait` mark: the dwarf's own appearance, a soldier's helm, an unnamed creature's species portrait (24 › Portraits). If T-959 draws busts only where its own panels ask, call its API from `CreatureGraphics.portrait`.
- Take out the species' glyph that `CreatureGraphics.portrait` writes into the frame if the bust covers it. Keep the tooltip with the creature's name.

## Tests

Unit: the creature view's portrait shows the same bust as the creature's Units row (the same pixels for the same name). Picture golden `iso/gui-dwarf` changes only in the portrait's cells: rewrite it with `npm run golden:update -- iso/gui-dwarf` and look at the PNG.

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`; every file under `test/golden/render/` byte-identical. No sweep.
