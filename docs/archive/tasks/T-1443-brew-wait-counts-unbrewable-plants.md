# T-1443 — "Waiting for plant (98 available)" with Drink 0: the brew order counts plants that cannot be brewed

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 3) · **Severity:** minor (the fort ran dry with the order saying the plants were there) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (`deep-327-1`). The farm grew turnips, as the crop picker offered first ("turnip · 20 days · food"). By Autumn 26, Year 1 the top bar read Drink 0, and the Orders panel said:

> ☼ x8 Brew drink · waiting for plant (0)
> Waiting for plant (98 available)

Stocks showed 98 plants, nearly all turnips. The still said "Still #1 is idle: no plant." Drink stayed at 0 to 23 for the rest of the year.

The recipe `brew` takes `plant_food` with `materialProperty: brewable`. A turnip is `plant_food` but not brewable (`src/content/plants.json`). The order's line counts every `plant_food` (`workshopBlockText` → `waitingFor` in `src/ui/messages.ts`), so it says 98 are available when none is. The same count is in the food warnings: "The brew drink order at any workshop will take 36 plants of the 89 food" (Autumn 13) and "Food is running low: … The brew drink order at any workshop takes plants: [o] lower or remove it" (Winter 14, 22). Those warn about plants the order cannot take.

A new player reads "98 available" and cannot tell why the still is idle. Nothing says which plants brew. The crop picker says "food, drink" for barley and strawberry and "food" for turnip, but the order and the still never point back to it.

## What to do

- The waiting line counts only inputs that match the recipe's whole input, material property included: "Waiting for brewable plant (0 available): barley, strawberry, wild berries … brew; turnips do not."
- The still's idle note names it too: "Still #1 is idle: no brewable plant (98 plants, none brewable)."
- The brew order's food warnings ("will take N plants of the M food") count only brewable plants.

## Spec

- `docs/02-systems/12-workshops-and-professions.md` (§ Operation: the waiting reason).
- `docs/04-implementation/ui-screens/panels.md` (§ Orders: the waiting line).
- `docs/02-systems/24-ui-and-input.md` (§ Alerts: the food-kept warnings of a brew order).

## Tests

- A UI test: with 98 turnips and no brewable plant, the brew order's line says 0 brewable are available, and the food warning does not count the turnips.

## Decision

As the file asks. The order's waiting line counts the units the recipe takes (material property and the order's filter) and names the property: "Waiting for brewable plant (0 available; 98 plants not brewable)", the row's short status "waiting for brewable plant (0)". The still's idle note: "Still #1 is idle: no brewable plant (98 plants, none brewable)." The food warnings count only what an order's input takes ("will take 40 brewable plants of the 69 food"), and an order that can take none of the food in stock (a brew among turnips) is not named. The property words are UI strings (`ui.material_property.*`: brewable, ale or wine, magma-safe).
