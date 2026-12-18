# T-1339 — The crop picker and plot panel don't say how long a crop takes, what it gives, or what fertilizer does

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** open

## Why

**Surface plots.** I chose crops for four plots and an underground plot from the crop picker (`crop-picker.webp`, `cave-picker.webp`). The picker lists names and marks some:

- "(no seeds)", in white;
- "not in spring", in red;
- "needs ash", in red.

It says nothing a farmer would choose by:

- how many days the crop takes;
- what it yields and what that is for (food, drink, fiber for cloth);
- that pumpkin is the only autumn crop;
- that nothing grows on the surface in winter here.

I planted flax without knowing it was my only linen, and turnips without knowing they ripen faster than barley.

**Underground plots.** The cave picker shows a different list (cavewheat, dimcap, pale bell, sporecloth, sweetroot) with no word on why. Only Help says cave crops need dark.

**The plot panel** shows "10 growing · 0 ripe · 13 empty" but not when the crops will ripen. Look on a farm tile opens the zone, not the plant. In graphics the crop's stage reads well (green rows, then golden barley and purple turnips; `farms-spring.webp`, `ripe-barley.webp`), but only at zoom 2–3.

**Fertilizer.** "Fertilize: off (272 in stock)" stayed off for three years. Nothing says what fertilizer is (it was the "farm" items in stock), what it does, or what turning it on costs. `[w]` is the only clue.

## What to do

- **Crop picker row:** after the name, its days to ripen in this season at this site and its use. For example: "turnip · 20 days · food" and "flax · 24 days · fiber (linen), seed oil". Use the plot's season growth percent (07 § Growth) and round down. Keep the existing marks.
- **Plot panel:** the crop line gets the stage and the day it ripens. For example: "10 barley growing, ripe about Summer 6".
- **Cave picker:** a one-line header, "Cave crops: grow in the dark, any season, if warm enough".
- **Fertilizer line:** say what it does, for example "Fertilize: off (272 in stock) · +N% growth, uses 1 a tile a season". Take the numbers from 07 § Fertilizer.

## Spec

- `docs/02-systems/07-plants-and-farming.md` § Farm plots, § Fertilizer, § Player-facing.
- `docs/04-implementation/ui-screens/panels.md` § the farm plot panel.
- `src/ui/strings.ts`.

## Tests

- A UI test of a picker row and of the plot panel's ripen line, spring and autumn.

## Done

- A crop's row: under "turnip", dim, "20 days · food" (days at this season's growth, rounded down; food, drink, cloth, runes). On one row with the name it was cut at the sidebar's width for "(no seeds)" crops, so it takes a second row.
- The plot: "10 barley growing, ripe about Summer 6" (its most-grown unripe crop, the middle one's growth left), or "…: will not ripen before frost".
- A cave plot's list starts with "Cave crops: grow in the dark, any season, if warm enough".
- Under the fertilize line: "+1 yield a plant; uses 1 a sowing (dung, compost, bone ash)". Fertilizer adds yield, not growth (07 § Fertilizer), so the line says yield.
