# T-916 — the three-year script misses its surface stockpile on six of the thirteen seeds where ambushes come

**Source:** [T-909's work file](../archive/tasks/T-909-depot-goods-no-room.md), a local probe of `setupThreeYearsFortress` on the sweep's seeds at master `8643bbcb` · **Size:** S · **Needs:** — · **Status:** open

## Why

Every routine that changes what the surface stockpile by the gate keeps finds it by one tile, `(cx − 1, cy + 6)` on the surface level: `keepWorkBelow` (T-580: no food or drink once the fortress eats below), `keepHallStore` (T-889's seed store, T-901's dressings store, T-909's bar store) and `keepFuelStore` (T-620). Where no tile of the planned 8 by 6 qualifies there, `setupThreeYearsFortress` places the stockpile elsewhere (`siteTiles`), and the lookup finds no zone: the filter is never changed.

At setup, the stockpile does not cover that tile on `three-years-p2-2`, `p2-4`, `p2-5`, `p4-3`, `p4-5` and `p4-6` (and `p0-1`, `p0-3` at peril 0). On those six seeds the surface stockpile by the gate keeps taking the food, drink, seed, bandages, cloth, wood and bars after the fortress eats below, so they lie where the raids and thieves reach them, as T-580, T-889 and T-901 meant to stop.

## What to do

- Keep the surface stockpile's zone id at setup (or find it as the general stockpile by its filter) and use it in every routine above.
- Judge it by a paired sweep: it moves only the six seeds' timelines at perils 2 and 4, and the two at peril 0 once T-909's seed store stands.
