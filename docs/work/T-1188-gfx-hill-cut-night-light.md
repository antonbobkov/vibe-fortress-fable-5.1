# T-1188 — At night the cut under a hill two levels tall stays at day light while the hill round it darkens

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
