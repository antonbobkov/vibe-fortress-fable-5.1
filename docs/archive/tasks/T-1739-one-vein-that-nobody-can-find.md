# T-1739 — One vein of deepsilver, and no way to tell where

**Closed:** 2026-12-26.

**Source:** [play-test 51](../../../reports/audits/2026-12-26-playtest-51.md), finding 2 · **Kind:** an aim that leads nowhere · **Severity:** medium · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

On Summer 4 of Year 7 the third cavern was opened, and the hint said: "Deepsilver lies within two tiles of magma, at the bottom of the world: the Sea of Fire's rim and the magma pools of the deep caverns." That was the best aim of the year.

I drove some 200 tiles of tunnel for it, half of them on z4 right above the Sea of Fire, from x 20 to x 77 and along the pools of the cavern. That was most of the miners' work for two seasons. There was no deepsilver to be seen. The one bar of the year came from a raid.

Save `c12-au25y7`.

## Cause

Read from the save afterwards: the whole map of 96 × 96 has 13 tiles of the ore, one vein, at (43..46, 92..95, z4..5), against the southern edge. The veins of a region are 0, 1 or 2 by its wealth (`src/content/wealthMultipliers.json`, `src/systems/terrain/generate/minerals.ts:276-286`), and each starts at a random wall tile near magma. The Sea of Fire lies under the whole map, so "within two tiles of magma" is almost every tile of z4 and z5.

The hint is true, and it is of no help.

## What to do (own pick)

- Let those who go down first tell of it. They already say what lies there and in which direction: "Hakon Pinepick comes back three steps to report fire where the floor should be, something green in the rock to the north-east and a wood of mushrooms" (`announce.cavern_word.3`). That was glowstone. If the map has a vein, one more thing for that list: "and something pale and blue, a long way to the south".
- Or put the start of the first vein within some 20 tiles of the third cavern's edge, so that who walks round the cavern finds it.
- If the region has none, the hint should not be shown.

## Done when

A player who opens the third cavern on a map with a vein has a direction to dig in.

## Decision

- The first of the two. The first word out of the third cavern ends with the pale metal where the map has a vein: "something pale and blue low in the rock", its side of the hearth, and "a long way" or "some way" (30 tiles). Not the level, and no tile.
- A hall that had that word before this rule is told once by its best miner, at the next hour. In save `c12-au25y7`: "A long way to the south-west, as one stands at the hearth. Nobody asked."
- The vein stays where it was generated, and a map without one shows neither the line nor the hint.
