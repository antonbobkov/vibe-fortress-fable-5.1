# T-836 — Renown from portable wealth, dwarves and trade

**Source:** T-802 ([report](../../reports/audits/2026-11-28-peril-grows-with-renown.md), § The fall margin) · **Size:** M (a measurement, then maybe a rule) · **Needs:** — · **Status:** open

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

## Done

- [ ] The measurement and the decision recorded here and in 18 § Renown.
