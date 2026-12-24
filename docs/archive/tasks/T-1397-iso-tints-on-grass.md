# T-1397 — On grass, the graphical map's zone tints and chop marks all but vanish; a pasture cannot be seen

**Closed:** 2026-12-24.

**Source:** graphics parity audit 2 (`reports/audits/2026-12-22-graphics-parity-2.md`, finding 1) · **Severity:** confuses · **Size:** M · **Needs:** mock-ups for the owner (a look change) · **Status:** done on the branch

## Why

23 § Graphical mode fills a zone's tile with its tint at `ZONE_TINT_ALPHA` (0.25), the colour lifted so its brightest channel is at least 192, and draws a dashed border in the same tint. That reads on worked stone (`53-zones-stone.png`): every zone is a coloured wash, though barracks, stockpile, meeting area and sanctum are all pale blue-greys there, as compost, dining hall and dump are one olive in both modes.

On outdoor grass, at the default zoom (2, `Auto` at 1920 × 1080) and at zoom 4, it does not read (`51-zones.png`):

- **A pasture is invisible.** Its green wash over green grass changes nothing you can see. Only the two-pixel dashed border shows, and that one is green on green too. Pastures are always on grass, and since 12-08 they gained much (T-1335–1346, T-1355, T-1371, T-1380). Glyph mode shows the same pasture as a clear green block.
- **Farm plot, gather, compost, dining hall and dump** all become the same olive shift of the grass. A farm plot is found by its crops, not by its ground (`55-misc.png`). Glyph mode shows a brown plot, an olive gather patch and so on, one colour each.
- **Archery range, barracks, tomb, meeting area, sanctum, stockpile** are the same pale veil, told apart only by the dashed border's hue.
- **Chop marks under a canopy.** A chop designation is a 0.45 diamond on the ground, and on a tree tile the crown covers most of it. In a wood at zoom 2 four marked trees are hard to find among the unmarked ones (`54-retest.png`, last card). Glyph mode puts the tint behind the tree's glyph, where it shows at once.
- The temperature overlay's graphics wash is also faint beside glyph mode's (`52-overlays.png`); same cause, lower stakes.

Glyph mode does not have this problem because its tints blend into a black cell's background, not into a bright, textured ground.

## What to do

A look change: make mock-ups for the owner first; do not pick in the task. Options to draw, on the played fortress's pasture and farm plots and on a wood with chop marks, at zoom 2 and 4, day and night:

- **A. Stronger border.** A solid one- or two-pixel border in the tint lifted toward white (or with a dark under-line), corners marked; the fill as now. Cheapest; the inside still reads as plain grass.
- **B. Fill that changes the ground.** On grass, the zone's fill desaturates or darkens the grass under it before tinting (so a pasture reads as mown, a farm plot as tilled soil), or a hatching / stipple pattern per zone kind.
- **C. Kind marks.** A small faint symbol per zone kind repeated every few tiles (a hoof for pasture, a sheaf for farm plot), as the cut's hatching tells material classes apart.
- For chop marks under canopy: draw the designation's outline (or a small axe mark) over the crown, not only under it.

## Tests

Unit: on a grass tile, a pasture tile's pixels differ from an unzoned neighbour's by at least a set contrast (say a luma step or a hue step) at zoom 2; same for a chop-marked tree. Graphics goldens with zones on grass re-recorded and named.

## Spec

- `docs/02-systems/23-rendering.md` § Graphical mode (step 8 tints, zone border), § Tuning constants (`ZONE_TINT_ALPHA`).

## Decision

**Owner, 2026-12-24:** A, the bold border: each side of a zone on its edge is a solid band in the zone's own graphics colour with a dark rule inside it; the inside stays plain grass; the graphics zone colours of the mock-up page; a tree marked to chop has the ring round its foot. The patch is `reports/designs/2026-12-22-grass-readability/t1397-A.diff`.

## What was done

- `ISO_ZONE_COLORS` (`src/render/constants.ts`) holds the graphics colour of every zone kind; glyph mode keeps the palette's rows.
- `layers/overlays.ts`: a zone's side is a band two pixels deep (three when selected) with a dark rule inside it, in place of the dashed line. The fill is as it was.
- `layers/plants.ts`: a tree marked to chop has the ring drawn after its picture. The mock-up's patch asked the scene for a tile's overlays at every tree; the layer asks the map for the mark, and only on the level in view, where the mark itself is drawn.

## Done when

`t944-overlays` (the band, the rule, the selected zone, one colour to a kind) and `t941-plants` (the ring); the graphics goldens with zones re-recorded.
