# T-1412 — Embark prices: the seeds and the splints do not follow the catalog's price rule, and nothing checks it

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** decide, minor (every embark) · **Size:** S · **Status:** open

## Why

`embark-catalog.md`: "Price = item value × (100 + `EMBARK_MARKUP_PERCENT`) / 100, rounded up, for common quality" (markup 20). The prices are authored in the table; no code computes them, `EMBARK_MARKUP_PERCENT` (`src/systems/embark/constants.ts`) is used nowhere, and no test checks a price against the rule. Computed with 13's value formula from `items` and `materials` (a container's own value added):

| Entries | Price | The rule gives | Note |
|---|---:|---:|---|
| `e_splints` (4 pine splints) | 10 | 20 | half price since Wave 3 |
| the 12 `e_seed_*` (10 seeds in a bag) | 15, 27 or 39 | 32, 44 or 56 | below the price of the bag alone: an empty linen bag (`e_bag`) is 20 |
| `e_ale`, `e_dimcap_ale`, `e_bellwine`, `e_flour` (in a barrel or bag) | 55, 55, 103, 43 | 56, 56, 104, 44 | rounded to nearest, not up |
| animals | value × 1.2 | — | the rule's "animal values" (02 § Concepts) reads as no markup; `e_war_dog` is twice a dog |

The 32 other item entries follow the rule exactly. A buyer of seeds gets their bag for less than an empty bag costs; the preset totals in the catalog (1,482–1,490) rest on these prices.

## What to do

Decide per group: the seeds' price is deliberate (cheap seeds help a first farm): then say in the catalog that seed entries are priced by hand, and value their bag at its own price or leave the bag out; the splints are a slip: price them 20, and recheck the four preset totals against `EMBARK_BUDGET_BASE`. Say "rounded" (not "rounded up") or fix the four container rows; say how animals are priced. Add a content test that prices every entry by the rule and lists the stated exceptions, and make the price rule read `EMBARK_MARKUP_PERCENT`.

## Spec

- `docs/03-content/embark-catalog.md` (the rule and the rows); `docs/02-systems/02-embark-and-loadout.md` § Concepts, `EMBARK_MARKUP_PERCENT`.

## Tests

A content test: every catalog entry's price equals the rule's, except the named exceptions; the four presets total within the base budget (t1250 already checks the budget).

## Decision

- **Seeds** stay cheap on purpose (a first farm): a seed entry is priced at its ten seeds alone, by the rule, and its bag is not charged (12, 24 or 36, down from 15, 27, 39). The bag was the "linen bag at 5" of an old cloth value; an empty linen bag costs 20.
- **Splints** were a slip: 20, the rule's price.
- **Containers**: the rule stays "rounded up"; the four container rows move to it (ale and dimcap ale 56, bellwine 104, flour 44).
- **Animals**: the species' value with the same markup (they already were); a war-trained one costs twice that. Brightleaf (worth 0) is the one entry priced by hand.
- The presets' totals move: Balanced 1,478, Miner's Guild 1,491, Farmstead 1,471, Warband 1,488 (all within 1,500).
- `embarkRulePrice` (`src/systems/embark/price.ts`) reads `EMBARK_MARKUP_PERCENT`; a content test prices every entry by it.
