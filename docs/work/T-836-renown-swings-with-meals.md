# T-836 — Renown swings by a third within days

**Source:** T-802 ([report](../../reports/audits/2026-11-28-peril-grows-with-renown.md), § The fall margin) · **Size:** M (a measurement, then maybe a rule) · **Needs:** — · **Status:** open

## Why

Renown is `wealth / 2000 + dwarves × 0.2` (18 § Renown), and most of a settled fortress's wealth is meals: 71% in playtest 7 (81,323 of 115,252 ☼). On `playtest-1126-p2` at peril 2 the six-year probe saw renown at 60.0 on day 557, 58.0 on day 569 and 40.9 on day 577, then between 41 and 53 until day 652. Party sizes follow the renown of the day a raid is warned, so the same fortress sends for a raid of 14 one week and of 20 the next. T-802 had to keep its step once reached for this reason. A wavering renown would have turned sieges off before the first one came.

## What to do

1. Measure what moves renown over Years 3 to 6 of the probe: food made and eaten, loot taken, trade, deaths. Use `test/scenarios/t802-probe.test.ts` on `t802-tmp-probe-rule`, extended to log wealth by item class daily.
2. Decide whether renown should count food at all, or count it at a lower weight, or follow a slower mean (for example the season's highest). Any change moves every party size, so it needs the sweep, the defence check and the six-year probe.

## Done

- [ ] The measurement and the decision recorded here and in 18 § Renown.
