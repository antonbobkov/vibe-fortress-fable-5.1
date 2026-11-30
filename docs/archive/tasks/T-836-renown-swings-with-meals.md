# T-836 — Renown from portable wealth, dwarves and trade

**Closed:** 2026-11-29, in 8e277a04, d683213b, c90cd87f, 57f94103, abfbea1a.

**Source:** T-802 ([report](../../../reports/audits/2026-11-28-peril-grows-with-renown.md), § The fall margin) · **Size:** M (a measurement, then maybe a rule) · **Needs:** — · **Status:** open

## Why

Renown is `wealth / 2000 + dwarves × 0.2` (18 § Renown), and most of a settled fortress's wealth is meals: 71% in playtest 7 (81,323 of 115,252 ☼). On `playtest-1126-p2` at peril 2 the six-year probe saw renown at 60.0 on day 557, 58.0 on day 569 and 40.9 on day 577, then between 41 and 53 until day 652. Party sizes follow the renown of the day a raid is warned, so the same fortress sends for a raid of 14 one week and of 20 the next. T-802 had to keep its step once reached for this reason. A wavering renown would have turned sieges off before the first one came.

## Owner's decision (2026-11-29)

"Discount food for renown calculation." The owner expects stronger raids as a fortress grows wealthier, but wealth should mean lasting wealth, not the larder. So step 2 below is decided: food (meals, drink, raw and cured food) counts toward renown at a low weight or not at all; choose the weight from the measurement in step 1 and record it. A slower mean is still open as an addition if food alone does not steady it. Measure as T-819 says (paired sweep, defence check, the six-year probe); a cost from raids now coming smaller or later is expected and is the point.

## Owner's decision on the formula (2026-11-29, later the same day)

Renown is the sum of three parts:

- **Portable wealth.** Each item counts at its value weighted by its value per unit of weight, up to a cap. A stone block, a log or a plain granite table counts almost nothing; a gold goblet counts fully. Raiders want what they can carry off. Food still counts little or nothing, per the decision above; check whether portability alone already does that, and discount it explicitly if not.
- **Dwarves, linearly**, as today's `dwarves × 0.2` term does; choose the weight.
- **Trade volume**: what the fortress traded with caravans, over a recent window (for example the last year), since traders talk.

**Smoothed over a season** (owner, same day): renown is the mean of the daily sum over the last season (for example a running mean of the last 28 days, or an exponential mean with that span), so one feast, one raid's loot or one caravan does not swing it. Party sizes and T-802's step read the smoothed value; record whether T-802's kept-once-reached step is still needed.

Choose the cap, the weights and the trade window from measurements, so that a settled fortress reaches renown 60 around Year 4 at peril 2, as now (T-802's calibration), unless the measurements argue otherwise. Record them in 18 § Renown and `threat-schedules.md`. Show the parts in the Threats panel, for example "Renown 48: goods 30, trade 6, people 12", so the player can see what draws attention. Constructions and rooms are not items and do not count.

## What to do

1. Measure what moves renown over Years 3 to 6 of the probe: food made and eaten, loot taken, trade, deaths. Use `test/scenarios/t802-probe.test.ts` on `t802-tmp-probe-rule`, extended to log wealth by item class daily.
2. Decide whether renown should count food at all, or count it at a lower weight, or follow a slower mean (for example the season's highest). Any change moves every party size, so it needs the sweep, the defence check and the six-year probe.

## Decisions made in the work

The rule is 18 § Renown and 13 § Portable value; the figures are in [the report](../../../reports/audits/2026-11-29-renown-from-portable-wealth.md).

- **What moved renown.** Food: 60% to 75% of the wealth in Years 2 to 4, from 1,853 to 58,684 marks within Years 3 to 5, and down by up to 19,590 in a week (ten points of the old renown). Loot, thieves and deaths moved it a point or two, except a siege that wiped the fortress; trade was 300 to 1,800 marks a caravan. What lasts is gear and clothing, about 80% of the items that are not food.
- **Portable value.** `value × min(1, value / (cap × weight))`, so value per weight below the cap counts in proportion and twice over (a stone block 5%, a log a fraction of 1%), at or above it in full. The weight is the item type's weight class (`items.md` `weight`), one unit of `light` 1, `medium` 3, `heavy` 10 (13's `WEIGHT_UNITS_*`): the content has only classes, no numeric weight, and materials' density was left out so gold, being dense, is not punished. Cap 20 marks a unit (`RENOWN_PORTABLE_CAP`): a gold mug, a cut gem, a metal breastplate, a fine meal count in full, an iron bar a quarter. The cap barely matters for the script (a cap of 10 or 40 moves the goods by +5% or −13%).
- **Food at 10%** (`RENOWN_FOOD_PERCENT`). Portability alone keeps 99% of the food (meals are light and dear), so it is discounted explicitly: food is the categories under `food` and `drink`. 0% was rejected so that a larder is not invisible; 20% brought the step sooner on both seeds.
- **Installed furniture is out** with rooms and constructions (an item flagged `Installed`, a bed in a room, is part of the building).
- **Trade.** `TradeCompleted`'s `givenValue + receivedValue`, the merchants' valuations; gifts (`GiftGiven`) are not trade. A window of 112 days (a year, `RENOWN_TRADE_DAYS`, *unmeasured*) so each civilization's yearly caravan counts once; divisor 400 (`RENOWN_TRADE_DIVISOR`), so trade is 2 to 12 of renown. The trades are saved, `[day, marks]`, and dropped on the day they leave the window. Trade raises renown and renown raises the caravans' budgets (20): a small loop, left as it is.
- **People** stay at 0.2 a dwarf: 16 at the script's 80, a quarter of renown 60.
- **Smoothing: an exponential mean of each part with a span of 28 days** (weight 2 / 29 on the new day), not a running 28-day mean: one number a part to save, the same centre of mass (13.5 days back). The first day sets the mean, so a new game and an older save start from the day's parts. Renown earned (a vault, +10) is added whole and not smoothed. Renown changes only on `DayPassed` and on a deed: 18 no longer subscribes to `WealthChanged` and `ImmigrantsArrived`, nor recomputes on a dwarf's death; it subscribes to `TradeCompleted`. Portable wealth is a scan of every item once a day (`items.portableWealth`), not an incremental total, so nothing new is saved by 13.
- **The goods divisor, 700** (`RENOWN_GOODS_DIVISOR`), calibrated on the probe's logged days: both seeds reach 60 in Year 4 at peril 2, as now (rule days 376 and 388; base 446 and 417). At 800 or more, `three-years-p2-3` never reached 60 in six years, because its old step came from a food peak.
- **T-802's kept step stays.** Smoothed, a settled fortress did not cross back (60.3 to 67.5 for two years after its step); only the siege that broke `playtest-1126-p2` brought renown below 60. The step costs nothing where renown holds and keeps "the Gloam do not forget". `RENOWN_WEALTH_DIVISOR` and `calculateRenown` are gone.
- **The panel.** The Threats panel's first line is the peril alone; under it "Renown 48: goods 30, trade 6, people 12", in whole points, with ", deeds 10" once a deed has earned renown.
- **The cost.** At peril 2 the step and the first siege come about two months sooner (Year 4 autumn, not Year 5 spring, the base's step falling in a closed-pass winter), and `playtest-1126-p2` is wiped in Year 4 instead of Year 5. At peril 3 neither fortress reaches peril 4's rows any more (its old step was a food peak), so sieges of 32 come instead of 40. The three-year sweep, paired, passes (deaths −0.75 ± 11.44, living +24.5 ± 30.01); the defence check passes (6.38 of 8 turned back, base 5.75).

## Done

- [x] The measurement and the decision recorded here and in 18 § Renown.
