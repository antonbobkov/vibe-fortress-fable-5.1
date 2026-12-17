# T-1304 — A fire's lift of the night outdoors still falls in tile steps

**Source:** T-1283 (the fire light's warmth is now laid over a floor smoothly) · **Size:** S · **Needs:** mock-ups · **Status:** open

## Why

T-1283 lays a floor's fire light over it blended from its corners, so the warm pool falls off smoothly with no tile steps. Outdoors at night (or under a gloomy sky) the light also lifts the dark (`ISO_FIRE_LIGHT_NIGHT_LIFT`), and that lift is still each tile's lighting step: the floor's brightness round a camp fire or a burning tree at night steps from tile to tile, under the smooth warm wash. Underground nothing is darkened, so this shows only on the surface at night: the picture golden `iso/creatures-needs` (a hearth on open ground at night) shows faint diamond steps round the smooth warm wash.

## What to do

Mock-ups of a burning tile and a lantern on the surface at night, now and with the lift blended across the floor too (for example the floor drawn at the night's steps and a lighter wash laid over it by the same corners), then a pick. Keep the cached layers: a still frame costs nothing.

## Spec

23 § Graphical mode › The cut (the fire light outdoors at night).

## Tests

The light's corners at night (T-1283's test of shared corners, for the lift); the surface goldens at night if any.
