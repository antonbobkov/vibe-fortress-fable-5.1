# T-821 — Master's sweep is over the deaths bound after the T-810 and T-817 script changes

**Closed:** 2026-11-28, in 8468faa1, 7c8032de.

**Source:** [T-819](T-819-sweep-drift-check.md) · **Size:** M · **Needs:** — · **Status:** open

## Why

The master sweep at `f1c62fc4` is blocked on the deaths bound: 151.25 deaths, against a bound of ≤ 132.5. Against the drift reference (`3ea0aba9`, run 46128973487: 1143.5 living, 117.25 deaths) it shows:

- +34 deaths (±15.0) and −78 living (±28.0);
- every timeline moved, 29 up and 21 down;
- most of it at peril 4 (+28.75 ±12.9).

That is a cost by T-819's rule. Read [testing-strategy.md](../../process/testing-strategy.md) § Judging a change by its paired seed-shifts, and § Master's drift.

Only two merges sit between the reference and `f1c62fc4`. Both change the sweep's scripted player, not the game:

- **T-809/T-810 (`dd6af5cf`).** The scripts trade on the tick a session opens and close it when done (`stepTrading` in `test/scenarios/three_years_economy.ts`). Its own sweep (46072469596, base 4c8e61d7) gave 1107 / 117. See [T-810](T-810-trader-held-at-depot.md).
- **T-817 (`f1c62fc4`).** The scenario's smelter counts surface fuel (`fuelToHand`), so a surface smelter smelts iron instead of burning lignite. See [T-817](T-817-three-years-main-alloy-steel.md).

T-815, the Balanced loadout (`6978d449`), moves the sweep too. Measure it in the chain.

## What to do

1. Sweep `dd6af5cf` on a temporary branch, then pair each step with `npm run sweep:compare`: reference → `dd6af5cf` → `f1c62fc4` → `6978d449`. Reuse existing runs where they exist. Name the step that costs.
2. Trace the largest movers, especially at peril 4. Find what the scripted fortress now does differently and what the dead were doing. Possible causes include more iron and steel leading to more kit or more fights, or trade sessions changing who is where during raids. Prefer local seed runs for tracing.
3. Decide. A cost may mean the script now plays badly, or that it plays better and so meets more danger.
   - If the script plays badly, fix the script.
   - If the new play is reasonable, record that and propose, for the owner, moving the reference or the bound, with figures.
   - Do not change game rules without a paired sweep.

## The paired chain

Twenty-seed sweeps, shifts 0/50/100/150, paired by `npm run sweep:compare` (pooled; deaths and living with their noise):

| Step | Runs | Moved | Deaths up / down | Deaths | Living | Verdict |
|---|---|---|---|---|---|---|
| reference `3ea0aba9` → `dd6af5cf` (T-809/T-810) | 46128973487 → 46153026832 | 80 of 80 | 29 / 21 | 117.25 → 151.25, **+34** (± 15.0) | 1143.5 → 1066, **−77.5** (± 28.0) | cost |
| `dd6af5cf` → `f1c62fc4` (T-817) | 46153026832 → 46139551323 | 20 of 80, all peril 0 | 0 / 0 | **0** | **−0.5** (± 0.5) | pass |
| `f1c62fc4` → `6978d449` (T-815, with T-819's tooling merged in: `a7d3ce9e`) | 46139551323 → 46153029283 | 80 of 80 | 21 / 29 | 151.25 → 121, **−30.25** (± 17.7) | 1065.5 → 1115, **+49.5** (± 39.4) | pass |
| reference → `6978d449` (master's drift now) | 46128973487 → 46153029283 | 80 of 80 | 29 / 22 | 117.25 → 121, **+3.75** (± 10.3) | 1143.5 → 1115, **−28.5** (± 33.2) | pass |

`6978d449`'s own verdict passes the bounds (121 deaths ≤ 132.5, 1115 living ≥ 1046.63).

And T-810's script change on its own base, the measurement T-810 made before pairing existed: 4c8e61d7 (run 46071452774) → `e96bcab1` (run 46072469596), 80 of 80 moved, 25 / 25, **−4.75** deaths (± 10.75), **+13.25** living (± 29.6), pass. `e96bcab1` is the same script as `dd6af5cf`; T-809's game change reaches no sweep job (the script raises only craft, build and trap jobs, never a dig designation's).

## Findings

- **The whole step is `dd6af5cf`, and in it T-810's script.** T-817 moves only peril-0 timelines and no death; a probe of its fuel test on six peril-2 and peril-4 seed-shifts (p4-5 at 50, p4-1 and p4-3 at 100, p2-1 at 0, p2-5 at 150, p4-6 at 50) found the old and new counts on the same side of `FUEL_SHORT` at every call: below the gate the count is unchanged.
- **The same script change measured twice disagrees by about two noises**: −4.75 on its own base, +34 on the reference, whose base differs only by T-812 (stone-craft experience) and documents. One step on (T-815's loadout, every timeline moved again) master is back to +3.75 from the reference. A cost that a later, unrelated parting of the timelines takes back is not a rule's cost; it is T-814's finding again: when every timeline moves, a few peril-4 collapses rule the pooled figure, and the noise, read from the spread of all 80 differences, understates such tails.
- **The peril-4 rise (+28.75) is a few collapses.** `dd6af5cf`'s peril-4 deaths 399 against the reference's 284; two seed-shifts hold 105:
  - `three-years-p4-1` at shift 100, 53 deaths (31 in the reference), 39 of them **drowned** on days 211 to 217: the cistern script's floodgate was left open (below).
  - `three-years-p4-5` at shift 50, 52 deaths (12): a gloam siege on day 254 met 52 dwarves with 104 drinks and no water inside (the cistern begun on day 90 was not done by day 257; it took 145 to 166 days on the other timelines too); by day 257 39 stood at critical thirst, went out, and 44 died outdoors in eight days.
  - `three-years-p4-3` at shift 100 (45 → 0 living): three waves (+10 dwarves) and the raids took the eight to extinction by day 243.
  - Across the peril-4 seeds, T-810 calls the trader more (TradeOpen 244 → 283 in the peril-4 logs) and trades less (offers 182 → 171), since a visit's trade is closed when there is nothing to do and asked for again when the depot's goods are worth more. That is how a player plays the screen, and on its own base it cost nothing.
- **A script bug, latent before T-810: the cistern's shut pull was repeated.** `lookAtCistern` (`test/scenarios/cistern-well.ts`) pulled the lever again whenever no pull job was pending and the gate had not moved; it read a pull as pending only by seeing its job. Under the raid of day 205 the sheltering dwarves stood by the lever, so each pull's job was done within the 20 ticks between two looks, and the script pulled six times in 100 ticks before the gate followed the first (`LINK_DELAY_TICKS`): seven toggles in all, so the floodgate ended open after `filled`. The well then went down over the open cistern, and the brook came up the well into the hall. In the three sweeps' peril-4 logs it happened once (7 pulls; no other timeline pulled more than twice).

## Decided while doing it

- **No rule is backed out, and the reference is kept.** T-810's script plays reasonably and paired as a pass on its own base; T-817 changes nothing outside peril 0; master `6978d449` passes its bounds and stands within one noise of the reference. Renewing the reference to `f1c62fc4`'s level would have fixed a high point of the noise as master's level; moving the bound is not needed.
- **The lever bug is fixed in the script** (`settled`: the lever is pulled again only once the gate stands as the lever asks, `on` ⇔ `open`). A pull whose job was lost leaves the lever as it was, so it is still pulled again. It changes only timelines where a pull was done between two looks. Its paired sweep (run 46187446464, `8468faa1`, against `a7d3ce9e`'s 46153029283): 0 of 80 timelines moved, so on this master no timeline hit the bug, and nothing else changed (121 deaths, 1115 living; drift +3.75, `pass`).
- **Not fixed here:** the slow cistern build in the dry peril-4 fortress (`three-years-p4-5`, 145 to 166 days on every timeline). It is the same on the reference, so it is no part of this drift; it is worth its own task if a siege's thirst keeps showing among the largest movers.

## Done

- [x] The paired chain, reference → `dd6af5cf` → `f1c62fc4` → `6978d449`.
- [x] The costly step traced.
- [x] Decided: the drift is the timelines parting; the cistern lever bug fixed; the reference and the bound kept.
