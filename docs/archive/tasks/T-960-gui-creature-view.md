# T-960 — Graphics: the creature view (the dwarf sheet)

**Closed:** 2026-12-08, in 96fe70cf.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-959 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The dwarf sheet is where the player reads a dwarf ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- Look's creature view in graphics mode: the portrait, needs as bars, skills with level pips and progress, the mood gauge, thoughts with their hint cards, health on a body outline, the worn and held gear as a paper doll of item icons, the animal and hostile views likewise.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/panels/look-dwarf.ts`, `look-animal.ts`, `look-hostile.ts`, `look-activity.ts`.

**Granted during the task (orchestrator, 2026-12-08):** `src/ui/panels/look.ts`, limited to `drawCreatureView` and `creatureSections` and the imports they need. The creature view is drawn there, not in the four files above, which only build its words. The grant covers a graphics-mode branch that leaves glyph mode's calls identical; the graphical drawing itself lives in `look-dwarf.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: every line of the glyph view has its graphical place (a test that walks the glyph view's facts and finds each in the graphics layout's cells or tooltips). Golden `gui-dwarf`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **The drawing is `CreatureGraphics`** (`look-dwarf.ts`). `drawCreatureView` makes one when `s.mode === 'graphics'`, else null, and passes it to `creatureSections`. Each place that draws a picture branches on it: `gfx === null` makes exactly the glyph call it made before, and the rest is `gfx?.…`. Glyph mode's calls are unchanged, so every file under `test/golden/render/` is byte-identical. `look-animal.ts`, `look-hostile.ts` and `look-activity.ts` need no change: an animal's and a hostile's view get the same portrait, skill and part bars and gear strip from the shared sections.
- **The cell route (D-256).** The rows, words, links and hit regions are the glyph view's. The pictures are T-957's existing marks over cells the glyph view already writes:
  - each need's `▓░` cells are a `bar` of tone `need`, with the need's words in its tooltip;
  - a skill's progress cells are a `skill` bar, measured by the new `skillProgress()` (`skillBar()` now reads it and writes the same cells);
  - a body part's cells are a bar of tone `good` from half its hit points and `bad` below;
  - the mood line gets a `bar` widget gauge of `mood / MOOD_MAX` from after its words to the row's end, tone good from Content (tier 3), bad at Unhappy (tier 1) and below, else value.
- **The "Helps:" is a `note` card** under its rows, wrapped as the glyph view wraps it (`wrapHang(text, cols − 4, 2)` behind four spaces), in the text colour rather than dim so it reads on the card. The card is spliced into the surface's marks where its first row began, so the painter draws it under that row's `[z]` key cap.
- **The portrait** is a `portrait` mark over the 4 × 2 cells at the view's top left (`PORTRAIT_COLS`, `PORTRAIT_ROWS`, local layout constants of the panel as `mood.ts` keeps its own). The first two pinned lines move right by five columns. The separator goes no higher than the portrait's foot. A view under three rows or 16 columns has none. T-959's portraits are not on this task's base, so T-957's placeholder frame draws the mark, with the species' glyph in its colour written in the frame's second cell and the creature's name as the tooltip. Hooking T-959's busts in is a follow-up.
- **The gear is a strip, not yet a paper doll.** Over the Equipment line there is one row (more if needed) of one-cell `icon` marks, `item:<id>`, with a blank cell between. They follow the order the Equipment and Wearing lines name the items. Each shows the item's glyph in its material's colour until the atlas's icons are drawn there, and its tooltip is the name the line gives it. The strip is not a link: the names below it stay the links, so Tab cycling and the hit regions are unchanged.
- **Not done, and why** (follow-up `T-987.md`):
  - Level pips: no mark draws pips, and a skill row has no free cells for them. At 34 columns the longest rows already push their bar past the edge.
  - The body outline: no mark draws a picture of a body plan toned part by part.
  - A paper doll laid out by slot.

  Each needs a new mark or sprite in T-957's or T-956's files.
- **Spec:** 24 § Graphical interface › Graphical layouts gains a paragraph on the creature view.

## Gates run

lint, typecheck, content:check, strings:check, interface:check, docs:check. Unit tests `test/unit/ui/graphical/` (T-960's eight tests included) and the Look tests (`m6-panels`, `t277`, `t332`, `t622`, `t627`, `t669`, `t706`, `t737`, `t760`, `t794`). Every file under `test/golden/render/` byte-identical. Picture goldens `iso/gui-settings`, `iso/gui-units` unchanged and `iso/gui-dwarf` new. CI on the branch, run 48033695522: checks, e2e (49 passed) and unit shards 1, 2 and 4 green. Shard 3 failed only `defence_year (M8)` ("building 0: expected false to be true"). The base's own gate run (48027168703 on 8edd0bf7) failed the same way. That is T-910's regression, which master reverted in ad3d199c, whose gate is green. This change touches nothing the simulation runs.
