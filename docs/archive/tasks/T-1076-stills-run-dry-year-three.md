# T-1076 — The stills run out of brewable plants at the end of Year 3 in a fortress of 50

**Closed:** 2026-12-10, in bc6fd84a.

**Source:** [T-982's work file](T-982-need-death-collapses.md), its replay of `three-years-p4-1` at shift 0 with the fixes (run 48535093368, `t982-probe-oldfix`) · **Size:** S · **Needs:** — · **Status:** open

## Why

With the dormitory no longer shut off, `three-years-p4-1` at shift 0 reached 51 dwarves by day 317. Its brewable plants fell from 118 on day 318 to none on day 332 (the farm's harvests behind two stills' brewing), the drink from 275 to 0 on day 333, and the dwarves drank at the well (`DrankWater` 12 to 24 a day) until a little brew came back on day 335. Nobody died by day 336, but a raid's alert in those days would find no drink behind the line. T-917 saw the same on `three-years-p2-3` (both sides out of drink at the end of Year 3, 73 dwarves).

## What to do

- Probe the farm against the population at the end of Year 3 (`T889_FOOD` of the six-year probe, or `t982_need_probe.test.ts`'s daily line): the plots, their crops in winter, the harvests and the brews.
- If the script's farm lags its population, grow it as a player would (more plots ahead of winter, or plants bought from the caravans); judge by the batched sweep.

## What the probes found

Base `t1076-base` (= master `ec1de255`), `t982_need_probe.test.ts` window days 280 to 336, shift 0:

- **`three-years-p4-1`** (run 48546286645): 48 to 50 dwarves. The three kitchens' lavish order kept 999 meals (42 days for 50), and they cooked 5 to 7 lavish meals a day from day 286 to day 319 while the meals stood at 527 to 757 and the dwarves ate about 20 a day. A meal's ingredients are any plant, and nothing keeps the brewable ones for the stills (12 § Materials kept for orders: an input of a category keeps nothing). The brewable plants fell from 68 (of 188) on day 295 to none on day 304 and again on day 322; the drink was 0 or nearly on days 322 to 337 and the dwarves drank at the well 280 times in the window. The brews ran at one to three a day, as many as the plants allowed. The farm's surface plots sow turnip first in every season (`SURFACE_CROPS`, food first), so the brewable plants came mostly from the cave plots, which stay the size of the wagon's cave seed, and in winter from them alone.
- **`three-years-p2-3`** (run 48546292243) and **`three-years-p4-3`** (run 48550578237): no shortage (69 dwarves with 433 or more drinks; 35 to 39 with 137 or more), the farm well ahead of the stills.

**Diagnosis: (a), the script.** Its kitchens and its farm do not scale their share of the plants with the stills: the kitchens hoard meals far past any need while the barrels run dry, and the surface strips grow food crops only. A player has both levers (the lavish order's quantity and each plot's crop) and would use them. No game rule is at fault, and drinking well water when the ale runs out stays as it is ("Well water under siege", `docs/fun-features.md`).

## Decisions made in the work

- One predicate drives both levers: **the stills want the plants** while the brewable plants in stock are fewer than the stills need to fill their order (`drinkStock` less the drink in stock, five drinks a plant) (`stillsWantPlants`).
- While they do, the lavish order keeps **14 days of meals instead of 42** (`lavishStock`; at least 120 as before). A first try at 21 days (the stills' own days) was too loose: on its timeline of `p4-1` (run 48546078866, 62 dwarves) the kitchens still cooked on to 625 meals while the drink ran out from day 286. Raw plants are food too, so a held kitchen starves nobody.
- While they do, a **surface plot sows a brewable crop (strawberry, barley) first** where the seed allows, and a plot sown with a food crop is sown again with one (`surfaceCrops`); the autumn list has no brewable crop and is unchanged. Once the stills have their plants a plot keeps its crop while its seed lasts, as before.
- Script only: `sweep: batched`.

## Measurements

Change `t1076-stills` (`ce35831c`, the code of the final commit), same window:

| Seed, shift 0 | Base run | Change run | Living on day 336 | Drink at its lowest | Well drinks in the window | Need deaths in the window |
|---|---|---|---|---|---|---|
| `three-years-p4-1` | 48546286645 | 48550562882 | 48 → 60 | 0 (4 days at 0) → 74 | 280 → 2 | 1 → 1 (the dwarf shut in, below) |
| `three-years-p2-3` | 48546292243 | 48550567356 | 69 → 75 | 433 → 365 | 0 → 0 | 0 → 0 |
| `three-years-p4-3` | 48550578237 | 48550573019 | 39 → 39 | 137 → 143 | 0 → 0 | 0 → 0 |

On the change's `p4-1` the brewable plants stood at 44 to 187 all through the window (the plants at 123 to 661) and the meals at 434 to 534. Its timeline is not the base's (70 dwarves by day 312 against 48): a raid on day 331 killed ten dwarves at the gate (seven killed, three bled out), most of them the squad on duty outside the second line at thirst 94 to 100 with no drink in their walker region. A fight's deaths are not this task's; the thirst of a squad held at the gate through a long alert is noted for the batch's sweep to watch.

Both timelines of `p4-1` (and the first try's) lose a dwarf to `starvation` at (19, 40, 31), idle in a walker region of its own with no way to the halls (day 302 on the base, day 282 on the change): filed as [T-1089-p4-1-dwarf-shut-in-south](../../work/T-1089-p4-1-dwarf-shut-in-south.md).
