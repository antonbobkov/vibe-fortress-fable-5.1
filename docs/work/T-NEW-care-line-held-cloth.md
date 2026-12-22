# T-NEW — A patient's Care line says "buy them" when the cloth is held for other wounded

**Source:** T-1442 (t-food-cloth, 2026-12-22) · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1442 gave the `NoDressing` alert and the bled-out death line their own words when the fortress has bandages or cloth but other wounded's dressing jobs hold every one (`dressing_held`, `dressing_promised`). The patient's `Care:` line in Look (`careLine` in `src/ui/panels/look.ts`, 17 § Player-facing behavior) still reads "Care: bleeding, and no bandage or cloth to bandage it. Buy them from a caravan, or weave cloth at a loom." in that case (`noDressingToBeHad` counts only the cloth to be had), and a tame animal's bleeding line ("… are bleeding and there is no bandage or cloth: buy them …") does the same. Both send the player to buy what the fortress has.

## What to do

When none is to be had but other wounded's dressing jobs hold some (17's `heldDressings`), the Care line says so ("Care: bleeding, and every bandage and cloth is held for other wounded."), and the animals' line likewise. Presentation only.

## Spec

- `docs/02-systems/17-health-and-medicine.md` (§ Player-facing behavior: the Care line, the animals' line).

## Tests

- A UI test: a bleeder whose fortress's cloth is all reserved by another's `stop_bleeding` has the held-cloth Care line.
