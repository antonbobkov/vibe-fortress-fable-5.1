# T-1668 — Forty orders of turnip supper are worth nearly as much as the hall

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 7 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In late summer I ordered forty fine meals from the plants that were about to rot. By Autumn 14 there were 210, worth 4,037 ☼. Without them the whole hall, with 26 bars of metal, its arms and its furniture, was worth about 5,000.

With a few crafts they bought everything that year: 42 bars and an iron pick in spring, and in autumn 41 linen cloth, wine, honey, bows and eleven points of reputation for 71 mediocre dinners. Beside that a silver bar is 25 ☼ and not worth the digging.

It is also funny, and it saved the year: the Thane's wish for twenty fine meals is how I found it out.

## Why

`cook_fine_meal` makes 6 meals of 3 plants, and `fine_meal` has a multiplier of 25,000 (`src/content/recipes.json`, `items.json`). Three plants of 1 ☼ become some 115 ☼ in a seventh of a day.

## What to do (pick one)

1. **Keep it**: a hall famous for its dinners is a good story. Then let the traders say so.
2. **Fewer meals**: 4 of 3 plants.
3. **They tire of it**: a caravan pays the full price for the first thirty meals and half for the rest, and says "We cannot eat them all before they spoil."

My pick is 3. It keeps the joke and gives metal its place.

## How to reproduce

`e-au14` in `out/t-playtest-44-saves/`: [s], food, meal, fine.

## Done when

The owner has chosen; with 2 or 3, a test holds the number.

## Decision

2026-12-25, orchestrator: 3. A caravan pays the full price for the first thirty meals and half for the rest, and says so. The joke stays.
