# T-1315 — Caravan cages don't say what animal they hold, and the merchants' animals starve in our log

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 6) · **Size:** S · **Needs:** — · **Status:** open

## Why

- Every Hillfolk and Wildwood caravan had a row "5 pine cages 615", "7 pine cages 837", "11 pine cages 1,323", "4 pine cages 486" (`trade-hillfolk-y1.webp`, `wildwood-wood-offence.webp`). 20 § Party says a live animal travels in a pine cage, its value the species' plus the cage's. The row doesn't say which animal: the dearest good on the list reads as an overpriced box. `rowName` names a container's contents from `items.inContainer`, and a caged creature is not an item there.
- While each caravan stood at the depot the log had "The sheep is starving. x4", "The goat is starving. x5", "The cow is starving. x3", "The mule is starving. x4" (Summer Y1, Y2, Y3; Spring Y4). These are the merchants' animals; 20 says caravan members eat their own supplies, but caged animals and mules starve on our map. A player thinks one of their own animals is dying.

## What to do

- Name the animal: "2 pine cages of sheep", "1 pine cage of a goat" (`ui.trade.packed`), and the pack animals not at all.
- Caravan animals (caged goods and pack mules) do not get hunger, or their starving lines are not announced to the fortress.

## Spec

- `docs/02-systems/20-trade-and-caravans.md` § Party (caravan animals' needs), `docs/04-implementation/ui-screens/trade-session.md` (packed good naming).

## Tests

- A UI unit test: a merchant cage with a sheep is named "1 pine cage of a sheep".
- A sim test: a caravan with caged goats stays 5 days; no `CreatureStarving` announcement for them.

## Decision

2026-12-17, by the agent (the simplest rule true to 20 § Movement step 7, "Caravan members eat and drink their own supplies"): a caravan's animals, its pack beasts and its caged goods (faction `trader:<civ>`), eat the caravan's own supplies: they neither hunger nor starve, at the depot or on the road. One the fortress buys becomes the fortress's and grazes from then on.

## Progress

- 2026-12-17: a cage row names its animal ("1 pine cage of a sheep", "2 pine cages of goats"), one row per kind; 08 skips `trader:` tame creatures in the hourly hunger. Spec 20 step 7 and 08 § Pastures and feeding. Tests: `test/unit/animals/t1315-caravan-animals-fed.test.ts`, `test/unit/ui/t1311-trade-session-words.test.ts`.
