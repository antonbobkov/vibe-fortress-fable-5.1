# T-1303 — A panel's `[s]` stocks cap and its `[x]` close cap stack into the corner

**Source:** T-1280's mock-ups (play-test 21, finding 2) · **Size:** S · **Needs:** a look check · **Status:** open

## Why

In graphics mode a laid-over panel's `[x]` close cap sits in its top right corner, and the status line's `[s]` stocks cap sits in the row above it at the same columns, so at 1920 × 1080 the two caps stand one over the other in the corner and read as one block (`reports/audits/2026-12-16-playtest-21/panel-rows-touch.webp`, `reports/designs/2026-12-16-look-fixes-1.html` § T-1280). T-1280 gave every row of text air and set each key cap a pixel inside its row, so they no longer touch, but they still stack. T-1280's option B asked for the two side by side; that moves cells (the stocks cap's or the close cap's place), which T-1280 left out so that no cell moved.

## What to do

Put the two caps side by side, or move the stocks cap left of the panel's top edge while a panel lies over its row. Check the hit regions and the tests that read the top row.

## Spec

24 § Graphical interface (the status line's stocks cap, a panel's close button).

## Tests

A `ui` test that the two caps do not share columns in graphics mode at 1920 × 1080; the graphical panel goldens that show the corner.
