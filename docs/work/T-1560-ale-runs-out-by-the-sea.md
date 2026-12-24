# T-1560 — Ale runs out unsaid in a hall that has any water to drink

**Source:** [play-test 36](../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A new player's first year on a coast. The ale was gone by Autumn 1 and nothing said so. The bar read "Drink 0" in its usual colour. From then on 14 dwarves walked some thirty tiles each to drink from the shore, at −4 of mood. T-1545's warning stays quiet when there is water in reach (`src/ui/drink-low.ts`), which is right for "dying of thirst" and wrong for this.

## What to do

With water in reach, a quieter line once, when the last drink is poured: "The ale is gone. They drink from the water at (x,y), 31 tiles away, and like it less. Brew: a still needs 5 barley and an empty barrel." It gives the walk, since that is the cost. "Drink 0" in the bar takes the colour of a lack.

## Done when

A test on a map with a shore: one line as the stock comes to 0, none while there is drink, and none of the thirst alerts.
