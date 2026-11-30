# T-836: renown from portable wealth, trade and dwarves, measured

**Task:** T-836 · **Date:** 2026-11-29 · **Code:** base `2111946d` (T-831's merge); the rule on branch `t836-renown` (`57f94103` for the sweep and the checks) · **Source:** [the T-836 work file](../../docs/archive/tasks/T-836-renown-swings-with-meals.md), [peril grows with renown](2026-11-28-peril-grows-with-renown.md) § The fall margin

## The rule measured

18 § Renown: renown is the sum of three parts, each the exponential mean of its days over a season (span `RENOWN_SMOOTH_DAYS` = 28), plus renown earned by deeds:

- **goods**: portable wealth (13 § Portable value: each item's value × min(1, value / (20 × weight)), weight 1, 3 or 10 a unit for light, medium and heavy types; installed furniture, rooms and constructions not counted), food and drink at 10%, over 700;
- **trade**: the marks traded with caravans in the last 112 days, both ways, over 400;
- **people**: dwarves × 0.2.

It replaces `wealth / 2000 + dwarves × 0.2`, recomputed on every wealth change.

## How

- **The six-year probe** (`test/scenarios/t836-probe.test.ts`, not merged; on the temporary branches `t836-tmp-probe-base` and `t836-tmp-probe-rule`): T-802's probe of the three-year script for 672 days, logging every day the wealth by item category, the portable part of each category at caps of 5, 10, 20 and 40, the trades, the loot and the dwarves. The seeds are `playtest-1126-p2` and `three-years-p2-3`, each at peril 2 and 3. Base a to c and rule a ran locally before the owner's rule of 2026-11-29 that long probes run on Actions; base d and rule b to d ran on Actions (`-f suite=scenario -f scenario=t836b` … `t836d`; runs 46335779849, 46335783060, 46335786171, 46335788890). The rule's daily renown replayed from its logged inputs matches the system's to a tenth, which checks the implementation.
- **The three-year sweep**, paired with master `58dee237`'s sweep (run 46286219414); T-831 moved no timeline from it, so it is `2111946d`'s too. Rule run 46328649272.
- **The defence check** and **the instrument**, against master `58dee237`'s (runs 46309744819 and 46309751713). Rule runs 46328652955 and 46328655946.

## What moved renown (the base, Years 3 to 6)

On `playtest-1126-p2` at peril 2:

| Year end | Wealth | Food and drink | Armour, clothing, weapons, tools | Everything else | Buildings and installed furniture | Dwarves |
|---|---|---|---|---|---|---|
| 2 | 52,908 | 39,534 (75%) | 9,593 | 2,764 | 1,017 | 37 |
| 3 | 83,138 | 58,249 (70%) | 18,681 | 4,717 | 1,491 | 65 |
| 4 | 88,103 | 52,895 (60%) | 27,853 | 5,528 | 1,827 | 77 |

- **Food** was the wealth, and it swung. Over Years 3 to 5 the food and drink of one fortress ran from 1,853 to 58,684 marks, and fell by up to 19,590 in a week: ten points of the old renown. Portability does not discount it: a meal is light and worth 10 to 60 marks, so at a cap of 20 portable value keeps 99% of the food. It has to be discounted on its own.
- **Loot and thieves** took less: a raid's loot or a thief's prize moved renown by a point or two, except the siege that wiped a fortress (60.6 → 40.6 in eight days on `playtest-1126-p2`).
- **Trade** was small: after Year 1 a caravan traded 300 to 1,800 marks both ways, eleven trades in four years.
- **Deaths** moved the old renown by 0.2 a dwarf; the people part is the same.
- **What lasts** is the soldiers' gear and the dwarves' clothing: armour, clothing, weapons and tools are about 80% of the items that are not food, and they count nearly in full at any cap from 5 to 20 (a cap of 40 halves the clothing). Stone, wood, ore, containers and furniture lying in stockpiles are 3% of the wealth, and the portable value takes them to a tenth of that or less. Buildings and installed furniture are about 2%.

## The choice

With the cap at 20, the food at 10% and trade over 400, a goods divisor of 700 brings both seeds to renown 60 in Year 4 at peril 2, as the old renown did (days 446 and 417). A divisor of 800 or more leaves `three-years-p2-3` short of 60 for all six years (its lasting wealth levels off at 23,000 marks and its dwarves at 80): its old step came from a food peak. A food share of 20% reaches 60 sooner on both. The parts at renown 60 are about two thirds goods, a tenth trade and a quarter people, as the owner's example has them.

## The six-year probe, before and after

| Probe | Renown at year ends (1 to 6) | Renown 60 | First siege | Raids (sizes) | Deaths Y4–6 | Living at the end | Largest fall in 8 days, Y3+ |
|---|---|---|---|---|---|---|---|
| `playtest-1126-p2` p2, base | 8.5, 33.9, 54.6, 59.5, 16.4, 15.3 | day 446 | day 449 (Y5), 32 | 9, 16, 16, 17, 14 + 14 | 87 | 0 (wiped in Y5) | 20.0 |
| `playtest-1126-p2` p2, rule | 8.8, 30.7, 52.9, 40.2, 24.8, 22.8 | day 376 | day 384 (Y4), 32 | 9, 16, 20, 20, 17 | 82 | 0 (wiped in Y4) | 6.7 |
| `three-years-p2-3` p2, base | 18.1, 28.7, 40.3, 51.8, 65.1, 60.1 | day 417 | day 448 (Y5), 32 | 12, 15, 16, 20 + 20, 20 | 11 | 79 | 9.5 |
| `three-years-p2-3` p2, rule | 13.9, 43.8, 52.3, 66.1, 63.3, 65.7 | day 388 | day 401 (Y4), 32 | 11, 16, 16, 20 + 20, 20 | 10 | 80 | 1.8 |
| `playtest-1126-p2` p3, base | 7.8, 30.4, 45.9, 54.7, 14.6, 12.8 | day 482 (to peril 4) | day 230 (Y3), 29; Y5, 40 | 10, 13, 18 + 20, 20, 24, 16 + 15 | 83 | 0 (wiped in Y5) | 35.9 |
| `playtest-1126-p2` p3, rule | 8.5, 30.2, 35.4, 48.7, 21.0, 19.9 | never | day 230 (Y3), 28; Y5, 32 | 10, 13, 20 + 20, 20, 20, 15 + 15 | 81 | 0 (wiped in Y5) | 2.3 |
| `three-years-p2-3` p3, base | 12.9, 33.0, 40.1, 58.3, 50.3, 55.3 | day 430 (to peril 4) | day 239 (Y3), 31; Y5, 40 | 10, 14, 20 + 20, 20, 24, 24 + 24 | 6 | 78 | 12.4 |
| `three-years-p2-3` p3, rule | 13.5, 46.9, 50.2, 56.3, 47.4, 52.2 | never | day 239 (Y3), 32; Y5, 32 | 11, 18, 20 + 20, 20, 20, 20 | 9 | 79 | 3.7 |

- **Renown no longer swings.** Its largest fall within eight days, Years 3 to 6, is 1.8 to 6.7 points against 9.5 to 35.9.
- **At peril 2 the step comes sooner** (days 376 and 388 against 446 and 417), and with it the first siege: both seeds meet it in Year 4, two months earlier. The base's step came in the winter, when the passes are closed, so its siege waited for the spring; the rule's comes in the autumn. On `playtest-1126-p2` the siege wipes the fortress in Year 4 instead of Year 5 (82 deaths against 87 over Years 4 to 6). The script has no answer to a siege of 32 on that seed at any peril (T-802); T-835 and T-842 are its answer.
- **At peril 3 the second step does not come.** The old renown reached 60 on a food peak (days 482 and 430) and lifted both fortresses to peril 4's rows: sieges of 40 and raids of 24. The steady renown stays at 47 to 56, so both meet peril 3's sieges of 32 and raids of 20. `playtest-1126-p2` is wiped by its Year 5 siege either way; `three-years-p2-3` loses 9 dwarves over Years 4 to 6 against 6.
- **The kept step.** On `three-years-p2-3` at peril 2 renown stayed between 60.3 and 67.5 after its step, for two years: a settled fortress does not cross back. Only the siege that broke `playtest-1126-p2` brought renown below 60 again. The step is kept: it costs nothing where renown holds, and the design's "the Gloam do not forget" stands.
- **Years 1 to 3** move either way: renown at the end of Year 2 is 3 lower on one seed and 14 to 15 higher on the other (`three-years-p2-3`, whose trade part was 10 to 12 that year). At peril 2 the raids of Years 2 and 3 stay within a point of the base's; at peril 3 that seed's Year 2 raid is 18 against 14.

## The three-year sweep, paired

| Group | Timelines moved | Deaths up / down / equal | Paired deaths | Paired living |
|---|---|---|---|---|
| peril 0 | 28 of 28 | 1 / 0 / 27 | +0.25 (± 0.25) | +1.25 (± 3.12) |
| peril 2 | 28 of 28 | 11 / 14 / 3 | −3 (± 8.05) | +5.25 (± 18.32) |
| peril 4 | 24 of 24 | 13 / 11 / 0 | +2 (± 8.31) | +18 (± 23.94) |
| **Pooled** | 80 of 80 | 25 / 25 / 30 | **−0.75 (± 11.44, −0.07 noises)** | **+24.5 (± 30.01, +0.82 noises)** |

Every timeline moves: renown sizes the caravans' budgets as well as the parties. Nothing reaches 1.5 noises, so no mover needed a trace; the largest are single collapses either way (`three-years-p4-4` at shift 50, −21 deaths; `three-years-p2-5` at shift 50, +15). The base's own sweep failed one seed job (`three-years-p4-4` at shift 50, master's T-156 witness "gate doors built"); the rule's did not. **Paired verdict: pass.**

## The defence check and the instrument

| | Raids turned back (of 8) | A soldier killed (of 8) | Dwarves killed by raids | Living at the end | Verdict |
|---|---|---|---|---|---|
| Base `58dee237` | 5.75 | 5.63 | 2.25 | 27.22 | pass |
| Rule | 6.38 | 6.25 | 1.88 | 24.88 | pass |

The instrument: base median 13, worst 9.75, living 154.88, wildlife-free 9.13; rule median 13, worst 9.25, living 154.75, wildlife-free 9.88, none extinct, no starved year. Pass.
