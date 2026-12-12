# T-1133 — Help › Legend: a wrapped row overprints the next, and flowers are a glyph

**Closed:** 2026-12-12, in da1128e6.

**Source:** [graphics play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) § 5 · **Size:** S · **Needs:** — · **Status:** open

## Why

In graphics mode, Help › Legend draws each row's picture over two rows of cells, with a blank row between rows. Two things break the page:

- **A wrapped row overprints the next one.** "tree: maple, oak, willow, ironwood" wraps, and "ironwood" takes the blank row, so it touches "tree: pine, tower shroom, yew" with no gap and their letters meet (`y02-legend-crop.png`, `y01-help-legend.png`). In glyph mode the same wrap is fine.
- **"flowers on grass (outdoors)" shows a text glyph** (a yellow bar) where every other row shows a picture (`y02-legend-crop.png`). The map draws flowers as specks on the grass tile; the legend has no sprite to show for them.

## What to do

- Give a wrapped legend row the rows it needs, plus the blank row, before the next row starts. Or let the picture column take the wrap's extra row and widen the text, so that "ironwood" fits on the row.
- Give the flowers row the grass tile with its flower specks (the terrain layer's picture at icon size), as the grass row shows grass.
- Check every legend page for the same two problems at 80 columns and at the large-text grid.

## Tests

Unit (graphics, 80 columns): on the trees page no two legend rows' text cells are on adjacent rows; the flowers row has an icon mark.
