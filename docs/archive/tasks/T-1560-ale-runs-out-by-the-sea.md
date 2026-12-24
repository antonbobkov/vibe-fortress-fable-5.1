# T-1560 — Ale runs out unsaid in a hall that has any water to drink

**Closed:** 2026-12-24, in 128785c3e.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A new player's first year on a coast. The ale was gone by Autumn 1 and nothing said so. The bar read "Drink 0" in its usual colour. From then on 14 dwarves walked some thirty tiles each to drink from the shore, at −4 of mood. T-1545's warning stays quiet when there is water in reach (`src/ui/drink-low.ts`), which is right for "dying of thirst" and wrong for this.

## What to do

With water in reach, a quieter line once, when the last drink is poured: "The ale is gone. They drink from the water at (x,y), 31 tiles away, and like it less. Brew: a still needs 5 barley and an empty barrel." It gives the walk, since that is the cost. "Drink 0" in the bar takes the colour of a lack.

## Done when

A test on a map with a shore: one line as the stock comes to 0, none while there is drink, and none of the thirst alerts.

## Decision

- A hall with water in reach gets one note when no drink is left that it can have, and none while there is some: where it drinks instead, the distance in a straight line, and T-1545's sentence on why no more comes. The words: "The drink is gone. 14 dwarves drink water at (12,40,z32) instead, about 31 tiles away, and nobody likes it. There is no still to brew more."
- "Drink" in the stock bar takes the alert colour from then on.
- It is told again by T-1545's rule (after twice the mark, or a season). Should the water freeze or be shut out, the two alerts are still news.
