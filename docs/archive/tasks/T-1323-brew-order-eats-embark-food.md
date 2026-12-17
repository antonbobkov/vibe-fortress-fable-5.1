# T-1323 — A brew order turns the embark's food into drink, and the first word comes at 8 food

**Closed:** 2026-12-17, in 69a4a9408.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 1) · **Size:** M · **Needs:** — · **Status:** open

## Why

Help › Start step 4 says "Build a carpenter's workshop and a still first", and the embark brings half a week of drink. So on Day 14 of Spring I ordered **Brew drink**, kept at 20, at the new still (`reports/audits/2026-12-17-playtest-23/brew-order.webp`). The picker showed "Brew drink · 4" with a plant icon. Nothing said the plants it brews are the fortress's food.

The Balanced embark's food is mostly plants. Food went 90 (Spring 1) → 69 (Spring 14) → 25 (Summer 1, four migrants) → 7 (Summer 5) → 0 (Summer 6). The alert that names the order ("Food is running low: 0 left, and the hall eats 77 a season. The brew drink order at any workshop takes plants: [o] lower or remove it.", `food-zero.webp`) came on Summer 6, with the food already gone. An earlier "Food is running low" line on Summer 3 spoke of farms, a kitchen and gathering, but not of the order. Dwarves went "hungry, nothing to do" until I removed the order and the turnips came in.

24 § Alerts ("Food a standing order eats") fires only while a `maintain` order is under its threshold, so it came and went with the drink count. The still is not stopped by design ("a hall may brew its last plants"), which is fine. But a new player meets this on their first order, following the Start help, and reads it only after the damage.

## What to do

Decide, then do:

- **A. Say it at the order.** The order picker's row and the order's line in the Orders panel say what it eats: "Brew drink · takes food plants (now 69 food, the hall eats 49 a season)". When the fortress has less than a season's food, the line is orange.
- **B. Keep a season's food from a maintain order.** As 12 § Cloth kept for dressings does for cloth: a `maintain` order with an edible input does not take food below a season's eating. Its status reads "food kept for eating". A `once` order still brews, so a player can choose to brew the last plants.
- **C. Both.** A's word, and B's rule for `maintain` orders only.

Also add to Start step 4: "a still brews plants you could eat: farm first, or brew a little."

## Spec

- `docs/02-systems/12-workshops-and-professions.md` § work orders (runnable), and a new § next to "Cloth kept for dressings" if B.
- `docs/02-systems/24-ui-and-input.md` § Alerts, "Food a standing order eats".
- `docs/04-implementation/ui-screens/panels.md` § Orders (the picker and the order line).
- `src/ui/strings.ts` `ui.help.start.4`.

## Tests

- A unit test: an embark with 60 plants, 7 dwarves and a `maintain 20` brew order at a still; after 20 days, edible food is at least a season's eating (B) or the order line carries the note (A).
- The picker's row string in a UI test.

## Decision

C, both. A `maintain` order whose recipe turns food into what is not food (a brew, a draught, tallow soap; not flax, sporecloth or grain, plants no one eats raw) does not take the fortress's edible units below a season's eating, `FOOD_KEPT_DAYS_PER_UNIT` = 4 days a unit, so 7 a dwarf (12 § Food kept for eating). The floor is waived while the drinks are fewer than the dwarves, or while the drink would run out before the food (a drink counted 3 days of one dwarf's drinking, `FOOD_KEPT_DRINK_DAYS_PER_UNIT`, a unit of food 4 days of eating): thirst kills sooner than hunger. The first version waived it only for a dry hall; the paired sweep showed the scripted fortress, holding its brews at the floor, drinking four times as much water, so a hall short of drink now brews, and one brew (four plants, twenty drinks) soon puts the floor back. A `once` order is never held, so a player can still brew the last plants. The picker says it ("· takes plants you could eat (69 food, the hall eats 49 a season)", orange while the food is short); a held order's line reads "food kept for eating (n)"; the workshop's idle note says the last food is kept. The food-order alert now also counts what `once` orders have still to take, so it comes before the food is gone, and it no longer names a maintain order that the floor holds. Start step 4 says a still brews plants you could eat: farm first.

## Progress

Done on branch t-newplayer-fixes: sim rule (workshops operate/reader), strings, picker and order line, alert, spec 12 and 24, panels.md, test/unit/workshops/t1323-food-kept.test.ts.
