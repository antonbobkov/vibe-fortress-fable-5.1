# T-851 — The burst rune draws `?` on the map

**Closed:** 2026-12-01, in efa85c6d.

**Source:** [T-837](T-837-charge-on-map.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

The `burst_rune` row of `items.md` § Powder has the glyph `▪` (U+25AA), which is not in the glyph set (`glyphs-and-colors.md` § Glyph set: CP437 and the content extras). The UI's `GLYPH_ALIASES` (`src/ui/surface.ts`) maps `▪` to `∙` for panel text, but the map's compositor resolves glyphs without the aliases and falls back to `?`. So a burst rune lying on a floor (23 § Compositor step 5, `things.ts` `itemOver`) and a rune set in a face as a charge (T-837's `chargeOver`) both draw a `?` in `rune_cyan`. Found while writing T-837's test (`test/unit/ui/t837-charge-on-map.test.ts` asserts only the rune's colour for this reason).

## What to do

- Give the rune a glyph the set carries: either change the row's glyph in `items.md` to a CP437 glyph that reads as a carved stone (`■` 254 or `∙` 249; `∙` is already the stone and pebble glyph of 23 step 2, so prefer `■`), and run `npm run content:export`; or add `▪` to the content extras of `glyphs-and-colors.md` § Glyph set.
- Check every other `items.md` glyph against the glyph set the same way, and add a `content:check` rule that an item, building or creature glyph is in the set (CP437 or an extra), so this cannot come back.
- A test: the rune lying on a floor and set as a charge draws its glyph, not `?`; tighten T-837's rune assertion to the glyph.
