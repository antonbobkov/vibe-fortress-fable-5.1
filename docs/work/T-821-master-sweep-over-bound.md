# T-821 — Master's sweep is over the deaths bound after the T-810 and T-817 script changes

**Source:** [T-819](T-819-sweep-drift-check.md) · **Size:** M · **Needs:** — · **Status:** open

## Why

The master sweep at `f1c62fc4` is blocked on the deaths bound: 151.25 deaths, against a bound of ≤ 132.5. Against the drift reference (`3ea0aba9`, run 46128973487: 1143.5 living, 117.25 deaths) it shows:

- +34 deaths (±15.0) and −78 living (±28.0);
- every timeline moved, 29 up and 21 down;
- most of it at peril 4 (+28.75 ±12.9).

That is a cost by T-819's rule. Read [testing-strategy.md](../process/testing-strategy.md) § Judging a change by its paired seed-shifts, and § Master's drift.

Only two merges sit between the reference and `f1c62fc4`. Both change the sweep's scripted player, not the game:

- **T-809/T-810 (`dd6af5cf`).** The scripts trade on the tick a session opens and close it when done (`stepTrading` in `test/scenarios/three_years_economy.ts`). Its own sweep (46072469596, base 4c8e61d7) gave 1107 / 117. See [T-810](../archive/tasks/T-810-trader-held-at-depot.md).
- **T-817 (`f1c62fc4`).** The scenario's smelter counts surface fuel (`fuelToHand`), so a surface smelter smelts iron instead of burning lignite. See [T-817](../archive/tasks/T-817-three-years-main-alloy-steel.md).

T-815, the Balanced loadout (`6978d449`), moves the sweep too. Measure it in the chain.

## What to do

1. Sweep `dd6af5cf` on a temporary branch, then pair each step with `npm run sweep:compare`: reference → `dd6af5cf` → `f1c62fc4` → `6978d449`. Reuse existing runs where they exist. Name the step that costs.
2. Trace the largest movers, especially at peril 4. Find what the scripted fortress now does differently and what the dead were doing. Possible causes include more iron and steel leading to more kit or more fights, or trade sessions changing who is where during raids. Prefer local seed runs for tracing.
3. Decide. A cost may mean the script now plays badly, or that it plays better and so meets more danger.
   - If the script plays badly, fix the script.
   - If the new play is reasonable, record that and propose, for the owner, moving the reference or the bound, with figures.
   - Do not change game rules without a paired sweep.

## Decided while doing it

## Done

- [ ] The paired chain, reference → `dd6af5cf` → `f1c62fc4` → `6978d449`.
- [ ] The costly step traced.
- [ ] Decided: script fixed, or a proposal recorded.
