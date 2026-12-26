# T-1755 — "Load of soil out of reach", with fifty loads of clay in the yard

**Closed:** 2026-12-26.

**Source:** [play-test 54](../../../reports/audits/2026-12-26-playtest-54.md), finding 3 · **Kind:** fault, words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The study of Glass stood at 20 of 100 from the end of autumn: "load of soil out of reach". The hall had 50 loads of clay. I believed the line and dug a whole room in loam for it. It did not help. Glass wants **sand**. Of that the hall had five loads, which all counted as out of reach (I did not look up where each of them lay). The study went on when I had bought nine loads of sand from the Mountainhome.

## Cause

The recipe asks for `soil_load` of the material sand (`make_glass_block`, `src/content/recipes.json`). `outOfReach` (`src/ui/messages.ts:1770`) reads only the item from the reason `out of reach <match>`, and names it without a material: "load of soil", by T-1243.

## How to reproduce

`p22-spring3` in `out/t-playtest-54-saves/`: Orders, or Look on the kiln at (60,53,z29).

## What to do (own pick)

An input that names a material is named with it, in every line that speaks of it: "sand load out of reach". The kiln's list, Orders, Jobs and Add order.

## Done when

On this save all four say sand, and pottery, which takes any soil, still says "load of soil".
