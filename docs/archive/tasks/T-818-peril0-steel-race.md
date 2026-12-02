# T-818 — the peril-0 smelter's open steel jobs lose their iron bar to the forge

**Closed:** 2026-12-01, in cf62afd6, 01d907b8, 386e69d8, e161a47e.

**Source:** T-817 (local `three_years_main` at 3bf4e2af, `three_years_steel` journal) · **Size:** M · **Needs:** — · **Status:** open

## Why

With T-817 the main fortress (`three-years-p0-3`) makes steel again, but one bar in year 3 (the pre-T-620 runs made 1 to 5): its 30-bar alloy order stands first from day 224 with 160 iron ore and 10 to 18 flux stones free, and the journal shows an `alloy_steel` job open on most weeks and a hematite job on the others, the order's count falling once. A job's inputs are reserved at the claim (11 § Assignment), and the smelter's one worker spends most of the day at its needs, so the forge's standing iron orders (picks, helms, battle axes, crafts) take each iron bar the smelter makes before the open steel job is claimed; the steel job then has no bar and gives way to the next iron smelt. The `alloy_steel > 0` witness passes on one bar.

## What to do

- Confirm the race from a journal of the smelter's job ids and their cancel reasons in year 3.
- Decide how the script's player keeps the iron for the steel at peril 0 (as the strong squad's T-616 rule does at perils 2 and 4: the forge's iron orders come off while steel is owed, or a small iron stock is kept back for the smelter), measure it with the sweep, and adopt it if the deaths hold.

## Done

- [x] The race confirmed or ruled out.
- [x] The main fortress makes steel with margin (several bars in year 3), or the reason it cannot is recorded.

## Findings

- **The race is confirmed.** A journal of the smelter's job events and the forge's claims of iron bars from day 217 (`T818_RACE`, observation only, in `three_years_economy.ts`), on `three-years-p0-3` at 6b871bb1 (run 46775737688; `three_years_main` there makes 4 steel bars, not T-817's 1): 14 `alloy_steel` jobs were created, 10 of them blocked `missing_input` and were cancelled `order_not_runnable` the next tick, and 4 completed. Each lost job follows the same steps: an iron smelt completes with 2 bars free, the smelter's next job is a steel job, the smith claims both bars for a forge job within 100 to 300 ticks, and the steel job finds no bar when it is next looked at, some days later, while its worker is at its needs. The flux (5 to 18 free) and charcoal (36 to 40) were always there.
- **The forge's pick order is the main competitor, not the armour.** 16 of the forge's 21 iron claims in year 3 were `forge_pick` (two bars each, 13 jobs: the maintain-2 order keeps refilling as miners take picks), 4 a helm, 1 a battle axe. A rule that spared the picks, as T-616's does at perils 2 and 4, would leave most of the race in place.

## Decision

Keep back a small iron stock (the second of the two ways), since the other takes every iron good off for the whole of year 3 at peril 0 while the 30-bar alloy order stands. Where no strong squad is built (`strongSquad` false: every peril-0 fortress, and the peril-2 ones with no ambushes), `keepIronForSteel` takes the forge's standing iron orders off while the alloy order is owed steel, the smelter has flux and fuel to hand, and fewer than 2 iron bars are free (`IRON_KEPT_FOR_STEEL`). The pick order is taken off too, but only while a pick is free, and goes back as soon as none is, so a miner who needs one still gets one. The orders go back as they were once 4 bars are free, or once the steel cannot be made (no flux or fuel) or is no longer owed. The forge's once orders (the first crafts, the gate's doors) stay. This is a rule for the test player, not a game rule. It is recorded in the testing strategy's three-year paragraph. No spec section changes.

The picks still take most of the iron the steel loses (15 claims with the rule). Holding the pick order longer would leave a new miner without a pick, so the rule stops there.

## Result

- `three_years_main` with the T-818 journal at 01d907b8 (run 46785532537, passed): `alloy_steel` 7 (was 4), 7 steel jobs lost (was 10), no dwarf death, 80 dwarves.
- Paired sweep 46785520817 against 46659523366: **pass**, 26 of 80 timelines moved (25 of 28 at peril 0, 1 at peril 2, none at peril 4). Deaths +1.5 (+1.06 noises), living -3.5 (-1.14 noises), 4 seed-shifts up and 1 down (+1.34 noises). The largest mover was `three-years-p2-7` at shift 0: deaths 1 to 6. The only failed job, `p4-5` at shift 50 (a T-176 invariant), fails the same way in the base run, and its timeline did not move.
- Instrument 46785525031: **pass** (pooled median 13, living 154.63). defence_seeds 46785528701: **pass**, 7.00 of 8.
- CI 46785536430 at 01d907b8: success, e2e 47 passed.
