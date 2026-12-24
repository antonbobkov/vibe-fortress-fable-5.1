# T-1549 — A people's regard grows so slowly by trade that its upper half is never seen

**Closed:** 2026-12-24.

**Source:** [T-1529's measurements](../../../reports/audits/2026-12-24-artifact-measurements.md) · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The three-year script's halls trade at every caravan, the rich ones for 9,000 to 14,000 ☼ in year 3. No people stood higher than 4 with them after three years, nor than 12 after five. A trade gives 5 at most, a year takes 1 back, and each people comes once a year. Bars of deepsilver are sold from 75: some nineteen years of the best trades. Only gifts do better (10 a caravan, for 1,000 ☼), which the script does not give, and nothing in the game says that they are the way.

Old work had the same fault and was moved to 5 and 20. The other bands were left alone.

## What to do

Look at what each band of 20 § Reputation opens and when a trading hall gets there. Then either let a great trade count for more than 5, or lower the bands, and say on the trade screen what the next band opens and that gifts count.

## Done when

A hall that trades as the script's rich halls do sees the band of deepsilver bars by a year named in the spec, measured on the five-year probe (`test/perf/t1529_years_probe.test.ts`).

## What each band opened, and when a trading hall got there

| Reputation | Opens | A rich hall of the script, before | Now |
|---|---|---|---|
| 5 | Old work, from year 3 | Year 4 | Year 3 |
| 20 | Mountainhome: old work of deepsilver | about Year 7 | Year 4 |
| 50 | Rare goods; Mountainhome guards in steel; no Hillfolk bandits | past Year 12 | Year 6 to 7 |
| 75 | Mountainhome: bars of deepsilver | some nineteen years | Year 8 |

What else reads it, point by point: the caravan's budget (+20 ☼), the margin (-1% at 20 points), and with the Mountainhome the season's chance of a wave (+2‰) and its size (one more at every 25).

## Decision

- What a visit's trades give is reckoned together, by the share of what the caravan brought that the hall bought: 15 at a quarter, in proportion below, and never less than the old +1, or +2 over 100 ☼. Before, each offer gave 1 to 5, so a great trade was worth no more than one of 2,500 ☼, and ten small offers gave 20.
- A share and not a sum in ☼: caravans grow with renown (5,000 ☼ in year 2, 30,000 in year 5, 100,000 and more in year 8), so any sum is out of reach early and a trifle late.
- Old work is left out of what they brought: one piece of 36,000 ☼ would make every other trade small.
- The bands stay, 5 and 20 for old work too. Its price, not the reputation, is now what holds deepsilver back.
- A barrow opened still costs 10 with the Hillfolk: about a good year of trade, and most of what a hall that hardly trades ever has. Left as it is.
- Shown: the trade screen says what the marked offer or gift adds, that trade and gifts raise reputation, and what the next band opens; the Civilizations panel says the last two.

## Measured

`test/perf/t1529_years_probe.test.ts`, eight years, twelve seeds, no gifts given (runs 51597154572, 51597158793, 51597162405, 51597166071). Reputation as the caravan of Year 8 came (the last that came, where a Wildwood one did not):

| Halls | Share bought a visit | Mountainhome | Hillfolk | Wildwood |
|---|---|---|---|---|
| p0-1, p0-2, p0-3, p0-4, p2-3 (rich) | 15 to 60% | 70 to 79 | 58 to 72 | 56 to 84 |
| p2-1, p2-2, p2-4 | 0 to 55%, uneven | 57 to 70 | 36 to 42 | 38 to 56 |
| p0-5, p2-5 | 3 to 33% | 47, 54 | 42, 22 | 23, 22 |
| p4-1, p4-3 (poor) | 0 to 45% | 25, 32 | 7, 18 | 11, 16 |

Three of the five rich halls had 75 with the Mountainhome when its Year 8 caravan came, the other two after trading with it. Old work was shown 14 times in the 24 hall-years of years 4 and 5, second showings with it, where T-1529 counted 8; one piece of deepsilver came in all, in Year 8 at 9,000 ☼.
