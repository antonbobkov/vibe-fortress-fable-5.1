# T-838 — The minerals exporter never tags coal `fuel`

**Source:** [T-829](../archive/tasks/T-829-powder-blast-core.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

Found while T-829 added `brimstone` to `minerals-and-metals.md`. In `scripts/lib/export/materials.mjs`, `exportMinerals` tags a row `fuel` with `if (/\bfuel\b/.test(notes))`, but the file holds the two `\b` as backspace characters (U+0008), not as the regex word boundary, so the test never matches and no mineral row is tagged `fuel`: `bituminous_coal` and `lignite` have no `tags` in `src/content/minerals.json`, and their materials are not `burnable`.

So `expectedOreCount`'s `glasslands` rule ("fuel minerals at half", 03 stage 7) never applies, and a coal ore tile does not burn. The coal *bars* are fuel through their item tags, so smelting is not touched.

## What to do

- Write the regex as `/\bfuel\b/` (a real word boundary) and re-export; check `bituminous_coal` and `lignite` get `tags: ['fuel']` and `burnable: true`.
- The fix moves glasslands maps (half the coal) and any map where coal ore meets fire. Measure: the world-hash golden, the T-495 tile hash, and a paired sweep (T-819's rule).
- Decide from the measure whether coal ore tiles should burn at all (05 § Fire); if not, keep `burnable` off for ores and keep only the tag.
