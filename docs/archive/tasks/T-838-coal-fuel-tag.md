# T-838 — The minerals exporter never tags coal `fuel`

**Closed:** 2026-12-01, in a295177b.

**Source:** [T-829](T-829-powder-blast-core.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

Found while T-829 added `brimstone` to `minerals-and-metals.md`. In `scripts/lib/export/materials.mjs`, `exportMinerals` tags a row `fuel` with `if (/\bfuel\b/.test(notes))`, but the file holds the two `\b` as backspace characters (U+0008), not as the regex word boundary, so the test never matches and no mineral row is tagged `fuel`: `bituminous_coal` and `lignite` have no `tags` in `src/content/minerals.json`, and their materials are not `burnable`.

So `expectedOreCount`'s `glasslands` rule ("fuel minerals at half", 03 stage 7) never applies, and a coal ore tile does not burn. The coal *bars* are fuel through their item tags, so smelting is not touched.

## What to do

- Write the regex as `/\bfuel\b/` (a real word boundary) and re-export; check `bituminous_coal` and `lignite` get `tags: ['fuel']` and `burnable: true`.
- The fix moves glasslands maps (half the coal) and any map where coal ore meets fire. Measure: the world-hash golden, the T-495 tile hash, and a paired sweep (T-819's rule).
- Decide from the measure whether coal ore tiles should burn at all (05 § Fire); if not, keep `burnable` off for ores and keep only the tag.

## Decision

Coal ore does not burn. 05 § Fire burns natural ground only outdoors and only trees, shrubs, grass and peat ("Fire never burns underground except on wooden constructions and items"), so a coal seam was never meant to catch; and a burnable ore material would only have let a coal ore *item* burn on a burning tile, while the coal bars it smelts to are the fuel and already burn. So the minerals keep the tag `fuel` (glasslands halves them) and the exporter writes every mineral material `burnable: false`. Written into 05 § Fire and minerals-and-metals.md § Ores.

No sweep or instrument map has the `glasslands` trait, and the tag has no other reader, so the sweep and the instrument are expected not to move.
