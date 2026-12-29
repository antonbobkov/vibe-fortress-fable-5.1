# T-1832 Night falls evenly, and a layer opened at night is dark at once

**Closed:** 2026-12-27.

**Source:** the owner, 2026-12-27: "there may be a small lighting visual glitch on switching layers. First time on a layer at night I see gradual darkening. Also darkening animation is kind of awkward - it's too quick and patchy. See if anything can be adjusted there".

The outdoors' light is part of the key of every kept layer (`outdoorSteps`, `src/render/iso/light.ts`; `light` in `src/render/iso/renderer.ts`). A changed light builds the layers again within the frame's budget, an older one standing in, so the map darkens in patches; a level last drawn by day is shown with its day layers and darkens patch by patch. Dusk is `ISO_LIGHT_PARTS` (4) steps over one game hour.

## Done when

A level opened at night is dark in its first frame, and dusk and dawn change the whole view together, in steps too small to see, over a longer time.

## Decision

The map is drawn in steady lights only, and passes from one to another by laying the whole view in the new light over the view in the old one at a growing share. Taking the light out of the layers altogether and darkening by one value would be cheaper, but one value is wrong where fires light the dark, on glows, marks and tiles beside the outdoors; the blend is exact there, and day and night stay the pictures they were. Dusk takes three game hours, one of them after sunset.
