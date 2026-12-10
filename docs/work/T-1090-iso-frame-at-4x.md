# T-1090 — The graphical map's frame at 4× on the reference fortress

**Source:** T-1075's measurement ([report](../../reports/audits/2026-12-10-graphics-moving-pass-and-snow.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

With the game at 4×, every creature in view moves each frame. On the reference fortress the frame takes 9.6–11.1 ms in Chromium on GitHub's runners, past the 8 ms budget: the composer draws about 1,000 moving ops (6.3–7.5 ms) and the moving pass takes 3.0–3.4 ms. The still frame draws 84.

## What to do

- Profile the `played` case of `test/perf/graphics-frame-page.ts` (the game at 4×, no snow). Find what the 1,000 ops are: the creatures' pictures and their redraws of the standing pictures around them, the silhouettes, the effects.
- Cut the composer's cost of a moving picture: fewer redraws (a creature's redraws clipped tighter, or none where nothing stands in front), or the boxes merged before they are drawn again.
- Keep the pictures pixel-exact (the measurement compares every tenth frame against every layer's own blit).

## Tests

The frame measurement's `played` case on the reference fortress within 8 ms on two runs; a unit test for any change to what the moving pass draws.
