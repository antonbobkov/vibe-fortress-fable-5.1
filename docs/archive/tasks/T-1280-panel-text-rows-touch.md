# T-1280 — Panel and status text has no line gap: rows touch, titles sit on the frame

**Closed:** 2026-12-16, in 9b604867c.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 2) · **Size:** M · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

In graphics mode the interface keeps glyph mode's cell grid and the bundled 8 × 8 font, drawn at two pixels a design pixel, so every letter fills its 16-pixel cell from top to bottom (24 § Graphical interface, 23 `ATLAS_FONT_DESIGN_PX`). Against the carved-stone panels this looks cramped at 1920 × 1080:

- In Look (a dwarf), the descenders of one row touch the capitals of the next: "joy" runs into "Skills", "hunger" into "rest", "Wil 54" into the row cut off below it. The panel's title "Eyvind Forgehall" sits on the frame's top edge, and the `[s]` stocks cap and the panel's `[x]` stack into the corner (`reports/audits/2026-12-16-playtest-21/panel-rows-touch.webp`).
- The status bar's three rows (date, weather and spirit; the panel keys; the hovered tile) are packed against each other at the bottom of the screen, the key caps touching the date row, with the log's rows packed above (`status-rows-touch.webp`).
- Orders, Stocks and the Kennel's building panel read the same: a block of text with no air.

Each word is readable, but the panels look like a terminal printout laid on a painted map, and reading a long Look or Orders panel is tiring. The map art is far more refined than the text over it.

## What to do

Mock-ups of Look, Orders and the status bar at 1920 × 1080, then a pick:

- **A.** Draw the font a little smaller inside its cell in graphics mode (letters about 13–14 px tall in the 16 px cell, centred, a pixel or two of leading), no cell moving, so tests that read text are unchanged.
- **B.** A, and the panel's title inside the frame's top bar (on its own plate), not on the frame's edge; the `[s]` and `[x]` caps side by side.
- **C.** A taller cell for panels in graphics mode (18 px rows). Moves hit regions; larger change.
- **D.** Keep it.

## Spec

- 24 § Graphical interface (how text sits in its cell, the title plate).
- 23 § The glyph atlas, if the font is drawn at a different size in graphics mode.

## Tests

Goldens of the graphical panels if a change is picked; `ui` tests unchanged under A and B (cells do not move).

## Mock-ups

`reports/designs/2026-12-16-look-fixes-1.html` § T-1280. The game drew them at 1920 × 1080 (Silverstair, Look at a dwarf, Orders, the status bar). The code is on branch `t-look-1-mockups` (`test/mockups/t-look-1/`).

- **A, lettering.** The interface's letters come from a sibling atlas: the design's row 1 and row 7 (the descenders) are a pixel shorter each, and the letter starts a pixel lower. Capitals are 13 px in the 16 px cell, and descenders stand 2 px clear of the next row's capitals. The shapes are crisp, with no fraction of a pixel, and glyph mode is untouched. The key caps still fill their row and touch the date row above.
- **B, A and plates clear of it.** The key caps sit a pixel inside their row, top and bottom. The title's plate reaches a unit above and below its row, so the title stands inside the plate rather than on its rim. The stacked `[s]` and `[x]` caps would need cells to move, so they were left.
- C (taller 18 px rows) was not mocked: it moves every hit region.

## Decision

**Option B** (orchestrator's agent pick, 2026-12-16). It ranks first for readability: every row of text gets air, and so do the caps and the title. A leaves the status bar's caps touching the date row. Both fit the art, since the shapes are the same crisp font. Both are cheap; B adds two insets.

## Progress

Done on branch `t-look-1`. The interface's words come from a lettering sibling of the glyph atlas (`GlyphAtlas.lettering()`, `letterRows`, `ATLAS_LETTER_SHORT_ROWS`): design rows 1 and 7 a pixel shorter and the glyph a pixel lower, so at 16 px a letter spans px 1 to 14 and two rows of text stand 2 px apart. Box-drawing glyphs keep the whole cell, so frames still join. A key cap sits `GUI_KEYCAP_INSET_PX` inside its row; a panel's title plate reaches a drawing unit above and below its row. No cell moves; glyph mode is unchanged. Spec: 23 § The glyph atlas and its table, 24 § Graphical interface and its table, `graphical-mode.md`. Test: `test/unit/ui/graphical/t1280-lettering.test.ts`. The `[s]` and `[x]` caps side by side would move cells, so it is left to `T-1303-panel-corner-caps-side-by-side.md`. Screenshots: `out/t-look-1-shots/T-1280-{look,orders}-{before,after}.png`, glyph check `glyphs-look-{before,after}.png` (byte-identical).

Frame times in headless Chromium (Measure, suite graphics; before run 49968577588 on master's code, after run 49971888721), median ms normalised to the reference fortress's still frame: reference fortress, one item moving 2.85 → 2.70, at 4× 6.02 → 5.58, at 4× at zoom 1 7.25 → 7.15, at 4× at zoom 4 4.41 → 4.13; played fortress, still 2.08 → 2.38, at 4× 3.99 → 3.68. No change beyond the runners' spread, all far inside 16.7 ms.
