# T-1150 — A dwarf bends to pick things up, and climbs stairs and ramps

**Closed:** 2026-12-12, in 8231f75c.

**Source:** [T-1129](T-1129-gfx-work-and-sit-poses.md) § Why (graphics play-test 6 § 1): the hauling and stairs items it did not do · **Size:** M · **Needs:** — · **Status:** open

## Why

Play-test 6 listed, beside the work poses: "Hauling: the goods show in the dwarf's hands, but picking up and putting down is a jump" and "Stairs and ramps: the walk is a slide between levels; a fall is a jump." T-1129 added the work, sit and wade poses and left these two.

## What to do

- **Pick up and put down.** On the step a carried thing appears or goes (13's carrier changes), play a short bend (two frames: stooped, hands at the floor) before the carried picture shows, or after it goes.
- **Stairs and ramps.** A step between levels slides along the stair's or ramp's slope (up or down the level's height) rather than straight across, and the climber plays walk.
- **Falls.** A creature that falls (04's fall) drops over a few frames rather than appearing below.
- Mind the atlas budget (`performance-budget.md`): a bend is two more frames on every adult dwarf layer and gear layer.
- Reduced motion: no bend, no slope; drawn on its tile.

## Tests

Unit: a dwarf picking up an item plays the bend for its frames, then carries; one stepping up a stair is drawn between the two levels' heights mid-step; Reduced motion draws neither.
