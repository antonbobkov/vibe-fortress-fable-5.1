# T-NEW — Immigrants bring bismuth picks

**Source:** [T-828](T-828-pick-speed-by-metal.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

Found while T-828 made a pick dig at its metal's `toolMult`. 21 § Composition, step 6 gives a miner who arrives while the fortress has fewer than `TOOL_STOCK_MIN` picks a pick "made of the first compatible material in registry order" (`materialFor` in `src/systems/immigration/index.ts`). The registry lists materials by id, so the first metal is `bismuth`: the miner's pick and a woodcutter's axe are bismuth, with `weaponMult` 0.30 and, since T-828, `toolMult` 0.60. `items.md` says a pick is "metal (copper or better)", and `items.json` allows any metal, so a forge can make a gold pick too.

T-828 kept it and logged it in [fun-features.md](../fun-features.md) ("The gold pick"): the three-year script keeps four iron picks, so an immigrant rarely brings one there.

## What to do

- Decide whether an immigrant's tool is copper (the lowest tier-1 metal, what `items.md` says a pick is), or the material the embark's or the fortress's own tools are made of; and whether the `pick` row's materials should be limited to `tier ≥ 1` metals so a forge order cannot make a gold pick.
- Either moves every timeline whose fortress falls short of picks or axes when migrants come: a paired sweep (T-819's rule) and the instrument.
