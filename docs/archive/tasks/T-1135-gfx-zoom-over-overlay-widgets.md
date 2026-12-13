# T-1135 — Zooming with the pointer on the minimap or the camera bar jumps the view

**Closed:** 2026-12-12, in d6d421d6.

**Source:** [graphics play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) § 7 · **Size:** XS · **Needs:** — · **Status:** open

## Why

`Ctrl+wheel` and `Ctrl+↑/↓` zoom about the tile under the pointer, or about the view's centre when the pointer is off the map (23 § Camera). The minimap, the level gauge and the camera bar sit on the map, and the zoom treats them as map: it anchors on the tile hidden behind the widget.

On `played-halls` centred on (24, 20) at zoom 2, measured with the hook:

- `Ctrl+wheel` down with the pointer on the minimap zooms out and moves the centre to (11, 23).
- `Ctrl+↑` with the pointer on the camera bar moves the centre to (27, 18).

The player is looking at the minimap and the fortress slides away. A plain wheel over the minimap changes the level, which is fine.

## What to do

- Treat a pointer over a map widget (the minimap, the gauge or the camera bar, i.e. any non-map mark on the map view) as off the map for the zoom anchor, so zoom keeps the centre.
- As an option, let `Ctrl+wheel` over the minimap zoom about the minimap tile under the pointer. The simple rule above is enough.
- Decide in 23 § Camera (the anchor's "off the map").

## Tests

Unit (graphics): `Ctrl+wheel` with the pointer on the minimap and `Ctrl+↑` with it on the camera bar keep the centre. With the pointer on the map, the zoom still anchors on the pointer.

## Choice

The simple rule: a pointer on the minimap, the gauge, the camera bar, the raid banner or a card of the feed is off the map for the zoom's anchor, for `Ctrl` + wheel and for `Ctrl+↑↓`; the zoom keeps the view's centre. No zoom about the minimap's tile.
