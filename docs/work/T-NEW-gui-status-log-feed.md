# T-NEW — Graphics: the status bar, the log cards and the feed over the map

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The status bar and the log are on screen all the time; the mock's top bar and notification cards are their graphical form ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The status bar's row 1 fields as icons (`icon:status/…`), the hostiles' red pill, the speed buttons; the hover line's picture of what it describes.
- The log strip's lines as cards with an icon and tone per kind; the feed of `GUI_FEED_SECONDS` and `GUI_FEED_CARDS` over the map view's top left, clickable to centre (constants in `ui/constants.ts`).
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/status.ts`, the log strip's drawing (`drawLogStrip`), `src/ui/graphical/feed.ts` (new), the two constants in `src/ui/constants.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each status field's icon and its tooltip's words; a card per log kind; the feed shows the newest alert for its seconds and a click centres. Golden `gui-fortress` (the fortress screen with the sidebar shut).

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
