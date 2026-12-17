# T-1288 — The lightning flash lights wall tops in stepped bright and dark wedges

**Closed:** 2026-12-17, in 2ecca1efe.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 10) · **Size:** S · **Needs:** a check of the clip, then mock-ups if it is by design · **Status:** open

## Why

T-1185 (option D, an orchestrator pick) lights the outdoor pictures with an additive flash. In a storm on Silverstair's surface (the record tool's storm scene, zoom 2, at the fortress wall and gate, `--center 18,12,32`), the flash frame lights the wall's top and the gate in hard-edged bright wedges next to unlit dark ones, stepped tile by tile, so for one frame the wall looks broken into patches (`reports/audits/2026-12-16-playtest-21/flash-wall-patches.webp`, the frame before for comparison: `flash-before.webp`). The grass round it lights evenly.

It may be the clip to the outdoor pictures (a wall top under open sky is outdoor, the wall's side faces and the building under the gate's roof are not, and the 8 px cells straddle both). It lasts a frame, so it hurts little, but in a long storm it flickers on the fortress's most important outline.

## What to do

- Check what the clip lets through on the wall: a wall top and its faces lit as one, or the flash clipped by whole pictures, not by cells.
- If it is the design, mock-ups of a flash on the wall and a pick (a whole-picture clip, or a weaker flash on built tops).

## Spec

23 § Weather (the flash), if the clip's rule changes.

## Tests

A render test: on the flash frame every pixel of an outdoor wall's top is brighter than on the frame before, or none is.

## Finding

A bug, not the design: 23 lists "a wall's top" among the pictures the flash lights. A wall block is not ground (its tile is not outdoor), so it was never listed. The diamonds of the outdoor ground behind it overlap its top and sides on screen, and the mask had no painter's order, so the overlaps lit as stepped wedges. No mock-ups were needed. Before and after renders are on [`reports/designs/2026-12-16-look-fixes-3.html`](../../../reports/designs/2026-12-16-look-fixes-3.html).

## Decision

The flash lists each block drawn, in painter's order with the ground (`FlashArea.lift`, `lit`). A block under the sky (its tile above outdoor, a face it shows toward an outdoor tile, or a cut top lit as the outdoors, a hill's) is lit over its whole picture. Any other block covers what lies behind it. A wall flashes whole; the hill's cut, which flashed in steps, now flashes evenly.

## Progress

- 2026-12-16: cause found (headless harness with the composite operations); fixed in `renderer.ts` `flashOf` and `draw-list.ts` `flashMask`; spec 23 § Fluids, fire and weather (the flash); test `test/unit/render/iso/t1288-flash-wall.test.ts`.
- 2026-12-17: frame times, Measure (graphics) on GitHub, master 5c62b1533 (run 50003526447) against this branch (run 50003565246), median ms: Node still 5.22 / 5.53, Node 4× 7.97 / 7.14, Node 4× zoom 1 9.73 / 9.29; Chromium still 3.67 / 3.35, 4× 5.32 / 4.89, 4× zoom 1 3.66 / 4.06, longest after a turn 5.57 / 5.98. All within 16.7 ms and within the runs' noise. Both runs failed only the release build's cold atlas build (1,609 / 1,581 ms against 1,500), as master does (docs/work/T-1309-atlas-cold-build-over-budget.md).
