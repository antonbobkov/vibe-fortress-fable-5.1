# T-1092 — The remaining three-cell levers read as green stripes; draw them as switches

**Source:** T-1086 and T-1081 (the graphics interface play-test of 2026-12-10, [report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1081 and T-1086 gave the toggle mark a `switch` look (a slide switch two cells wide, a margin above and below) for Settings and the standing orders, because the lever drawn in a one-row `[■]` is a half-row green bar that, on rows one under another, reads as stripes. The other `[■]` boxes still draw the lever: the Overlays panel's boxes, the stockpile editor's category tiles, the world map's biome and trait filter, and every `toggle` widget (`src/ui/widgets/toggle.ts`). Graphics mode now shows two looks for the same control.

## What to do

- Give those toggle marks the `switch` look (and keep the `[■]` out of the key caps where a label reads it as one), or make `switch` the look of every multi-cell toggle and drop the lever.
- Re-record the picture goldens that show them (`iso/gui-stockpile`, `iso/gui-world-map` where the filter is open) and look at each.

## Tests

Unit: each of those panels' toggle marks has the `switch` look in graphics mode; glyph mode unchanged.
