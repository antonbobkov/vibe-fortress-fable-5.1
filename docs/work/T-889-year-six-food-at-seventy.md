# T-889 — The three-year script's food runs out for seventy dwarves in Year 6

**Source:** [T-884's work file](../archive/tasks/T-884-sapper-gate-foot.md), the change's six-year probe of `three-years-p4-4` at peril 4 (run 47349543861 at `b1a8b195`) · **Size:** M · **Needs:** — · **Status:** open

## Why

With the sappers answered (T-884), `three-years-p4-4` at peril 4 lives into Year 6 for the first time: 44 living at the end of Year 3, 54 of Year 4, 61 of Year 5, 71 at the start of Year 6's summer. Then its food ran out. The hall's worst thought was `hungry` from day 589 (−1.78, and −9.26 by day 617); brewable plants fell from 844 on day 596 to 0 by day 617; 69 dwarves were starving from day 616 and all 69 died of hunger on days 634 to 637 (thirst low, 420 drink in stock). No raid carried food off (the siege of day 591 took arms and clothes; a thief 8 lavish meals). The three-year sweep never reaches seventy dwarves or Year 6, so the script's farms, kitchens and food orders have not been measured at that size.

## What to do

- Trace the food on that timeline from day 530 to 634 (the probe's `T873_ALL` stock lines in a window): what is planted, harvested, cooked and eaten each season, and where it stops keeping up.
- Have the script grow its food with its population as a player would (more plots, more cooks, food orders scaled to the dwarves), or find a rule that starves a fortress with food in reach.
- Re-run the six-year probe at peril 4 and record Year 6.

## What the trace found

The six-year probe now prints a daily food line (`T889_FOOD=<from>-<to>`, `T889Food` in the run's log): the food and seed in stock (seed by species and whether it lies outdoors, under a roof or carried), the day's sowing, harvests, cooking, brewing, eating, rot and thefts by units, the plots and their crops, the farm's jobs and hands, and the kitchens' and stills' orders.

- **Master's own timeline does not starve.** `2292de52` plays `three-years-p4-4` as T-884's branch did not (T-884's `b1a8b195` stood before T-886 and T-887): its base probe (run 47410026971, `T889_FOOD=420-640`) ends Year 5 with 4 deaths and 61 living and Year 6 with 2 and 71. But it lives on the same edge: a famine (`keepFoodFirst`) from day 461 to 528 and again from 582 to 600, no drink on days 464 to 468 and 580 to 588, and 277 to 379 raw plants eaten a season in the springs, when nothing was cooked.
- **The fortress eats from its eighty cave tiles.** Each season of Years 5 and 6 the cave farm (four plots, 80 tiles, 69 to 76 crops in the ground) gave 330 to 590 plants (dimcap and cavewheat); the surface farm, 22 plots of 252 tiles, held 0 to 64 crops and gave 13 to 241. A fortress of 61 to 73 eats about 34 meal units a day (17 plants cooked) and drinks 50 to 55 (11 plants brewed): about 780 plants a season, against 350 to 830 harvested. Winter and spring fell short every year, and the stores ran out each spring.
- **The surface farm lay fallow for want of seed.** A harvest gives back only the seed it was sown from (07), so the farm is as large as its seed, and the seed in stock was 17 to 88 units on average in each season of Years 5 and 6, for 252 surface tiles. The script bought 531 units of seed by day 343 (96 a visit while the budget allowed), yet on day 420 held 26 in stock and 83 in the ground. The rest went with the raids and thieves: 39 stacks of seed were carried off by day 420 (`stolen:seed`), with the bags, logs, barrels and bars of the surface stockpile by the gate, where the script kept its seed (`SURFACE_GOODS_BELOW` took everything but food and drink once the dwarves ate below). Frost took 91 crops (one seed each). In Years 4 and 5 the trade budgets were small (12 to 126 marks a visit at the Hillfolk and the Wildwood), so what was lost was not bought back.
- **On T-884's timeline** the same arithmetic ran out: plants fell from 844 on day 596 to 0 by 617 and all 69 starved with 420 drink in stock.
- **`three-years-p4-3` is the same cause** (the coordinator's trace of master `2292de52`, run 47416205718, `T890_FOOD=300-448`): raids carried off 60, 110 and 62 seeds in Year 4 and 452 over Years 3 and 4; on day 418 the fortress of 48 had 31 seed, 20 plants and 34 meals, and all 48 starved on days 443 to 447.

No rule starves a fortress with food in reach: the dwarves ate and drank what was there, the farm sowed what seed it had, and the raids took what lay at the gate. The gap is the script's.

## Decisions

- **The script, not a rule.** A player who reads "Raiders have escaped with … seed ×10" keeps the seed behind the gate, as the script already keeps the food and drink there (T-580). Nothing in 07, 13 or 18 does other than it says.
- **The seed goes below once the fortress eats below** (`keepSeedBelow`, from `keepWorkBelow`'s `fed below`, the first day ambushes are possible): a block of rock four by five off a corridor of the hall level (`hallBlockSite`, nearest the stair's foot), dug at routine priority and made a stockpile of the Seeds preset; once it stands the surface stockpile's filter drops `seed` (`surfaceGoods`), and the seed there is carried down. Peril 0 (no ambushes, so no `fed below`) is untouched: its fortress keeps everything on the surface as before.
- **Twenty tiles, no more.** Seed keeps in bags (25 units) or loose stacks (50), so the store holds some 450 units: on the change's timeline it filled in Year 5 (466 units below, 190 to 330 more lying outdoors), more seed than the farm's 339 tiles take: what overflows is seed the farm does not need, and the script still buys 96 a visit. Sizing the purchase to the fallow tiles is left alone: it would move every trade.
- **The bought seed is not re-bought after a raid**: with the seed below a raid no longer takes it, which is the cause; buying more with the small budgets of Years 4 and 5 would not have kept up.
