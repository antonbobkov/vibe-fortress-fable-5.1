# T-1289 — A stray pale stone patch floats in the black beside the map's edge

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 11) · **Size:** S · **Needs:** — · **Status:** open

## Why

On Silverstair's surface (z32, zoom 2), turned so the map's south-east side faces the viewer, a lone pale limestone-coloured parallelogram floats in the black outside the map, a little away from the map's side face, with nothing round it (`reports/audits/2026-12-16-playtest-21/map-edge-patch.webp`). It looks like a piece of the side face's strata drawn at the wrong place, or a face of a tile beyond the edge. It is small, but it is in plain view at the edge of the surface whenever that side is turned forward, and the black around the map is otherwise clean.

## What to do

Find which layer draws it (the map's side faces, a cut face of a column at the edge, or a ghost), and draw it in place or not at all.

## Spec

23 § Isometric view (the map's side faces), if the rule is unclear.

## Tests

A render test of the map's edge in each turn: nothing drawn outside the map's footprint and its side faces.
