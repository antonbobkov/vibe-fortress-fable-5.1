# T-856 — An item lying on a floor ignores its row's own colour

**Closed:** 2026-12-01, in d9a34297.

**Source:** [T-851](T-851-burst-rune-glyph.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

`items.md` gives most rows the colour `material`, but some name a palette colour of their own: soap `soap_white`, brimstone salve `brimstone_yellow`, the burst rune `rune_cyan`, the powder keg `charcoal_gray`, a cask of blasting oil `honey_amber`, coal `coal_black`, charcoal `charcoal_gray`, the draughts, the ember gland and others. The map's compositor draws an item on a floor (23 § Compositor step 5, `src/render/things.ts` `itemOver`) in its material's colour only, as step 5 says ("the category glyph and material color"), so those rows' colours never reach the floor: a burst rune or a bar of soap lying in a stockpile takes the colour of whatever material it was made of. A packed charge, by contrast, draws in its row's colour (step 5, T-837's `chargeOver`). Found while writing T-851's floor test, which checks only the glyph for this reason.

## What to do

- Step 5 of 23 § Compositor: an item whose row names a colour (anything but `material`) draws in that colour; a `material` row keeps its material's. The refuse overrides (`corpse_red`, `bone_white`, `rot_green`) stay first.
- `itemOver` reads the row's `fg` the way `chargeOver` does.
- A test: soap, a burst rune and a powder keg lying on a floor draw in their rows' colours; a stone block in its stone's. Move any render golden that shows such an item, through `npm run golden:update`.
- Display only: no sweep.
