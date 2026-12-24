# T-1559 — Brightleaf is worth nothing, so a caravan gives it away

**Closed:** 2026-12-24, in c37d4d526.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Autumn 13, Year 2: the Wildwood caravan had 461 brightleaf at a price of 0 each. The whole load came home with 24 cloths for a few figurines. It is the hospital's cure for infection, and the embark screen asks 24 ☼ for five.

## Why

Row `brightleaf` in `src/content/plants.json` (and `docs/03-content/plants.md`) has value 0, as a plant that is neither eaten nor brewed. The item takes its value from the plant.

## What to do

Value 1 in both places: with the item's multiplier that is 4 each, 20 for five and near the 24 of the embark. A caravan's stock is filled by worth, so look at what the amounts become: 461 is also far more than a year of patients needs.

It changes wealth a little, and world hashes. Is another good at 0? A content test should say so: nothing that a caravan sells is worth 0.

## Done when

Brightleaf has a price at the depot, and the content test holds.

## Decision

- Brightleaf's material is worth 1, so a sprig is worth 4 (its item's multiplier) and five at the embark come to 24 by the catalog's own rule; the hand price is gone.
- Every good on the caravans' lists was looked at. Loads of sand and clay, and dung (whose sack has a price), are worth nothing too. They stay so: a merchant who throws in the sand is a kept fun feature, and the lots are small. The content test names these three, so a fourth fails it.
- The Wildwood's caravan brings about a tenth less of it (at renown 10 a mean of 139 for 160, at renown 60 a mean of 401 for 453, over 200 drawn caravans). Its lists and weights are left as they are: it is a people of herbs, and now each sprig is paid for.
