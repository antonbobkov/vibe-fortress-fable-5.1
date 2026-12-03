# T-885 — A stair shaft blown open cannot be put back

**Source:** [T-873's work file](../archive/tasks/T-873-breakers-p4-six-year-cost.md), the six-year probe's trace of `three-years-p4-4` at peril 4 (runs 47058037670, 47058482617 and 47092787246, master `9dddc3b5`'s timeline) · **Size:** M · **Needs:** — · **Status:** open

## Why

On day 621 of `three-years-p4-4` (every siege-breaker row on) a raid and a siege that had come down the gate's stair shaft through a sapper's tunnel loitered on the tile nearest the hearth they could reach: two tiles from it, one level above the hall (the second line held them out of the hall level). The siege's powder porter stood there with two kegs, and 13's powder hazard set them off: the hearth is a fire within `POWDER_FIRE_RADIUS` on the level below. The great charge's 5×5×3 cube killed 67 Gloam and blew the shaft's stair tiles three and four levels down to open air. No dwarf climbed above the fifth level again; the 18 left starved on days 670 and 671 with 160 drink out of reach above. An earlier raid's single keg had already left a 3×3 crater on the same tile.

Two things meet here:

- **Powder goes off through solid rock.** `nearFire` reads a fire on the levels above and below with no regard to the floor between, so a Gloam carrying kegs to the tile over the hearth hall blows up. It is what 03 § Blasting, the hazards says, and it is a fine goofy outcome (`docs/fun-features.md`), but the tile over the hearth is where every party that cannot reach the hall loiters.
- **The shaft cannot be rebuilt.** 14 § Constructions puts an up/down or down stair only on a floor with open air under it, and a pick carves stairs only into natural tiles (03 § Tile transitions), so a stair column blown open across two levels cannot be put back where it was. The three-year script does not dig a new way either. [T-872](../archive/tasks/T-872-gatehouse-lost-to-breakers.md) is the same failure at the gatehouse tile.

## What to do

- Decide whether carried powder should go off through a solid floor or wall (the fire's tile and the powder's must share air, or a level apart only through open air or stairs), and whether stairs may be constructed in open air (as a floor is, on support). Record the decision in 03 and 14 with a unit test.
- Whatever the rules, the three-year script answers a cut shaft as a player would: once the hall and the gatehouse are of different walker regions with the alert Calm, it digs or builds a way back up and logs it.
- Re-run the six-year probe's `three-years-p4-4:4:1` case.
