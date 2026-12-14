# T-1188 — At night the cut under a hill two levels tall stays at day light while the hill round it darkens

**Closed:** 2026-12-13, in b59e9f01.

**Source:** T-1184 (branch `t-gfx-items`) · **Size:** S · **Needs:** nothing (a rule to pick in the renderer's light steps) · **Status:** open

## Why

The renderer darkens a cut top at night with the land round it when the tile the cut takes away (the one straight above) is outdoor (`renderer.ts` `stepsOf`, 23 § The cut). Under a hill one level tall that tile is the hill's top floor, outdoor, so the cut darkens. Under a hill two levels tall the tile above is the hill's rock, which is not outdoor (its own tile above is the top floor), so the cut there keeps the day's light at night: a lighter patch in the shape of the higher ground.

Before T-1184 only the ring of discovered tiles at the higher ground's edge showed it; the rest was black. T-1184 draws the whole higher ground's cut as the cut plane, so the patch is now the whole of it (seed `pt10-a`, the hill beside the wagon, level 28, at night).

## What to do

Give a cut top the outdoor light steps when the surface over its column is outdoor within the hill's height: walk up from the tile above while the tiles are blocks or floors, at most `ISO_LEVELS_BELOW` levels, and take the steps if the first tile with open air above it is outdoor. Underground cuts (rock up to a cave or a hall) stay unlit as now. Check it against the lighting change of T-1183 (the underground half a step darker), which touches the same function.

## Tests

Unit (`test/unit/render/iso/`): at night, the cut under a hill two levels tall takes the same light steps as the cut under a hill one level tall; a cut under a dug hall's floor takes none.

## Spec

23 § Graphical mode › The cut, Lighting.

## Decision

The walk this file asked for (up through blocks and floors to `ISO_LEVELS_BELOW` levels) also caught the underground: in `played-halls` (surface at z 31 to 34) the rock round the halls on z 26 reached the sky within eight levels and went a step darker at night, the hall floors not, so `iso-halls` changed in all ten views. Only something non-local (the view level's open ground somewhere near) tells a hill two levels tall from rock two levels under flat ground, so the rule is a depth instead: a cut top (`CUT_SECTION`, or T-1184's `CUT_UNDER_SEEN`) is lit as the outdoors when its column, walked up through blocks (an undiscovered tile counts as one), reaches an outdoor tile within `ISO_CUT_SKY_LEVELS` = 2 levels. Two matches T-1184's rule A, which draws the cut under seen rock only for hills up to two levels tall (a taller hill keeps a black core anyway). A floor (a hall's) stops the walk: no steps. The first two levels under open ground darken at night everywhere, as the first one already did (T-1070).

Moved: `iso/overlays` view 2 (the reference fortress's river at z 25, two levels below its banks): by day the banks' cut lost the underground shade beyond the ring beside the water and reads as one plane (`out/t-gfx-small-shots/t1188-overlays-2-before.png`, `-after.png`). Night pictures of the `pt10-a` hill: `t1188-hill-night-z1-before.png`, `-after.png`, and `-z2-` the same.
