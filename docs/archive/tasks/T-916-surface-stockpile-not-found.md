# T-916 — the three-year script misses its surface stockpile on six of the thirteen seeds where ambushes come

**Closed:** 2026-12-07, in f4254341.

**Source:** [T-909's work file](T-909-depot-goods-no-room.md), a local probe of `setupThreeYearsFortress` on the sweep's seeds at master `8643bbcb` · **Size:** S · **Needs:** — · **Status:** open

## Why

Every routine that changes what the surface stockpile by the gate keeps finds it by one tile, `(cx − 1, cy + 6)` on the surface level: `keepWorkBelow` (T-580: no food or drink once the fortress eats below), `keepHallStore` (T-889's seed store, T-901's dressings store, T-909's bar store) and `keepFuelStore` (T-620). Where no tile of the planned 8 by 6 qualifies there, `setupThreeYearsFortress` places the stockpile elsewhere (`siteTiles`), and the lookup finds no zone: the filter is never changed.

At setup, the stockpile does not cover that tile on `three-years-p2-2`, `p2-4`, `p2-5`, `p4-3`, `p4-5` and `p4-6` (and `p0-1`, `p0-3` at peril 0). On those six seeds the surface stockpile by the gate keeps taking the food, drink, seed, bandages, cloth, wood and bars after the fortress eats below, so they lie where the raids and thieves reach them, as T-580, T-889 and T-901 meant to stop.

## What to do

- Keep the surface stockpile's zone id at setup (or find it as the general stockpile by its filter) and use it in every routine above.
- Judge it by a paired sweep: it moves only the six seeds' timelines at perils 2 and 4, and the two at peril 0 once T-909's seed store stands.

## Decisions made in the work

- **The ids, kept at setup.** `FortressState` holds `surfaceStockpileId` and `surfaceDrinkStockpileId`, the zones `setupThreeYearsFortress` made. `setupStockpile` returns an id while its zone is still a stockpile. `keepSurfaceGoods` sets the surface filter (`surfaceGoods`) and serves `keepWorkBelow`, `keepHallStore` and `keepFuelStore`. No routine looks a stockpile up by a tile any more.
- **The drink stockpile too.** `keepWorkBelow` removed the drink stockpile by the still by the same kind of lookup, `(cx + 1, cy + 13)`, with the same fallback at setup. It now uses the kept id. No seed was found where this lookup failed: the probe's seeds removed it either way.
- No rule changed; `testing-strategy.md` § The long scenarios says how the script finds both stockpiles. No new fun feature.

## Measurements

At `745d27f4` (the change) against `t916-base`, master `15636ac4`. Gates under the owner's batch process for script fixes (2026-12-07): the paired sweep is batched on master.

- **Probe** (`test/perf/t916_surface_probe.test.ts`, `T916_PROBE=1`): `three-years-p2-2` and `three-years-p4-3` at shift 0. Base run 47968424474 (branch `t916-probe-base`: the base plus the probe), change run 47968430742. On both seeds and both sides the general stockpile does not cover `(cx − 1, cy + 6)`. On the base its filter stays `everything` to day 337. On the change it drops food and drink on the day the fortress eats below (day 61), then the seed, the dressings and the metal bars as their stores stand.
  - `p2-2`, what lies on the surface stockpile: the base still takes food and drink by the gate after it eats below (day 201: 11 food and 19 drink; day 221: 32 food and 20 drink; day 337: 35 drink). The change holds no food from day 81 and no drink from day 101; late in the run it holds the fortress's other goods (248 textile, 19 ammo by day 321). Dwarf deaths 20 → 15.
  - `p4-3`: the 9-tile stockpile emptied by day 121 on both sides. The change's filter is set from day 61. Dwarf deaths 27 → 15.
  - Each figure comes from one timeline, so the deaths are no verdict.
- **Paired sweep**: batched on master. The base sweep 47853934165 finished; the change sweep 47854014640 was cancelled in the queue under the new process.
- **Defence** (run before the process change): base 47853941265 pass, 7.00 of 8 turned back, 5.63 with a soldier who killed; change 47853951659 pass, 6.88 and 5.63.
- **Instrument** (run before the process change) 47853958948: pass. Pooled median 13, worst 9, sum of the living 152.13, wildlife-free 9.13.
- **CI** 47853966103 at `745d27f4`: pass.
- **Local**: typecheck, lint; `test/unit/t916-surface-stockpile-found.test.ts` (`three-years-p2-2`) fails without the change in `three_years_economy.ts`: "the surface stockpile takes no food once the fortress eats below: expected true to be false". The store units `t580-workshop-hall`, `t642`, `t889`, `t901`, `t906` and `t909` pass.

## Follow-ups

None.
