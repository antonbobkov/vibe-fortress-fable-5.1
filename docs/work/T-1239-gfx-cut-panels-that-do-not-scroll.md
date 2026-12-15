# T-1239 — A panel cut above the corner boxes that does not scroll loses its last lines

**Source:** T-1233 (build, 2026-12-15) · **Size:** S · **Needs:** — · **Status:** open

## Why

Since T-1233 a panel laid over the graphical map ends two rows above the corner boxes (24 § Fortress screen layout): one that would reach further is drawn into those rows, as on a shorter window, and its lists scroll. A panel that draws past them stands beside the map instead. But a panel that stops drawing at its last row on its own, without a scroll, is neither: it is cut and the rest is out of reach. Threats does this. At 1280 × 800 (the cap is 23 rows there, 40 at 1920 × 1080) its Caverns section loses "2: sealed" and "3: sealed" in the golden `test/golden/iso/gui-alert` (`out/t-1233-build-shots/gui-alert-before.png` against `gui-alert-after.png`). At 1920 × 1080 only a Threats panel of 41–45 rows (many raids at once) would be hit.

## What to do

Find the panels that stop at their last row without scrolling (Threats; check Mood, Calendar, Civilizations, the building panel), and either give them a scroll (the wheel and `↑↓` as in Help) or have them say they are cut so the fortress screen sets them beside the map (`FortressScreen.fitOver`'s `past`).

## Spec

24 § Fortress screen layout (the sentence on panels that cannot lay themselves out above the boxes).

## Tests

Threats at 1280 × 800 with three caverns: every cavern line is reachable (shown, or shown after a scroll).
