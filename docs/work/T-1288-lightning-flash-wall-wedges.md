# T-1288 — The lightning flash lights wall tops in stepped bright and dark wedges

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
