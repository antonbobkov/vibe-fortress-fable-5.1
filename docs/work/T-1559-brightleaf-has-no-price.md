# T-1559 — Brightleaf is worth nothing, so a caravan gives it away

**Source:** [play-test 36](../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Autumn 13, Year 2: the Wildwood caravan had 461 brightleaf at a price of 0 each. The whole load came home with 24 cloths for a few figurines. It is the hospital's cure for infection, and the embark screen asks 24 ☼ for five.

## Why

Row `brightleaf` in `src/content/plants.json` (and `docs/03-content/plants.md`) has value 0, as a plant that is neither eaten nor brewed. The item takes its value from the plant.

## What to do

Value 1 in both places: with the item's multiplier that is 4 each, 20 for five and near the 24 of the embark. A caravan's stock is filled by worth, so look at what the amounts become: 461 is also far more than a year of patients needs.

It changes wealth a little, and world hashes. Is another good at 0? A content test should say so: nothing that a caravan sells is worth 0.

## Done when

Brightleaf has a price at the depot, and the content test holds.
