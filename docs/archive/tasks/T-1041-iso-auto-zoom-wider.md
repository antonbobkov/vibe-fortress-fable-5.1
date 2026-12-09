# T-1041 — Graphics: the Auto zoom opens on a wider view

**Closed:** 2026-12-08, in d330155a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 5 · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

The graphics zoom `Auto` takes the largest level at which the map view, sidebar shut, is at least `ISO_AUTO_MIN_TILES` = 20 tiles wide (23 § Graphical mode › Camera). On the 1280 × 800 window of the screenshots that is zoom 2: about 20 tiles across and some 600 tiles in view, where the glyph map shows 80 × 44 = 3,520 (screenshot `01`: the glyph view holds the whole camp and both bandits, the graphics view a corner of it). Zoom 1 shows some 2,300 tiles and still reads: rooms, workshops and dwarves are plain at it (the audit's halls at zoom 1). A player who switches with `F6` loses most of the overview the glyph map gave, until they find `Ctrl` + wheel.

## What to do

- `ISO_AUTO_MIN_TILES` from 20 to 24, *unmeasured* (a look at the screenshots, not a play test). `Auto` is then zoom 1 on a window up to 1,535 px wide (1280: 40 tiles across), zoom 2 from 1,536 px (1920: 30 tiles), zoom 3 from 2,304 px.
- The settings' dim line under the list (`Auto` picks a larger cell on a large window) stays true.
- 23 § Graphical mode › Camera and its constants table: the new value.
- The owner may veto this by name at the merge; the screenshots the commit lists (the fixtures' surface and halls at zoom 1 and 2, 1280 × 800) are the evidence.

## Files

`src/render/constants.ts`; the e2e graphics specs if one assumes zoom 2 at 1280 × 800 (`test/e2e/graphics-*.spec.ts`), and the unit test of `Auto`.

## Spec

`02-systems/23-rendering.md` § Graphical mode › Camera, and its constants table.

## Tests

Unit: `Auto` on a map view 1280 px wide is zoom 1, on 1920 px zoom 2, on 2560 px zoom 3. E2E: the graphics specs pass at the new default (they assert through `isoView()`, which reports the zoom).

## Gates

lint, typecheck, docs:check, the unit test, the graphics e2e specs on GitHub (`ci.yml`). Glyph goldens and world hashes unchanged; the iso picture goldens fix their zoom and do not move; no sweep.

Run at the close: lint, typecheck, docs:check, strings:check, interface:check; vitest render, ui/graphical, golden, t967, t514 (613 passed); CI run 48239734482 green, e2e: 55 passed.
