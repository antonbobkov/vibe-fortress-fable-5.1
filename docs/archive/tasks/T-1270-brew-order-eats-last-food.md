# T-1270 — A keep-in-stock brew order brews the hall's last food

**Closed:** 2026-12-16, in 4208a036f.

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

At Boarkeep (7 dwarves, a tundra spring with nothing growing outside), I added "Brew drink · keep ≥ 220" at the still. I meant it as a standing order for drink. The still took the plants it could find. Each brew takes 4 plants and makes 20 drinks (`03-content/workshops-and-recipes.md`).

By Day 28 of Spring:

- **Food:** 103 → 7.
- **Drink:** up to 211.

The order still stood at "≥220 Brew drink · needs 4 plants, 2 in stock", "Waiting for plant (7 available)", with 7 food left for 7 dwarves (`reports/audits/2026-12-16-playtest-18/brew-ate-food.webp`, `stocks-food-7.webp`). The only warning was the generic "Food is running low. Check the farm plots' crops, order meals at a kitchen, and gather plants." Nothing tied the famine to the order; I found it by reading Stocks and Orders.

`12` § "Materials kept for orders" keeps materials for other orders. § "Cloth kept for dressings" keeps the last cloth from workshops for wounds. Nothing keeps the last food from the still. On a frozen site, where plants are the only food until summer, a new player's first standing order for drink can starve the hall.

## What to do

- Keep a reserve of edible plants from brewing, as the cloth is kept for dressings. For example, a brew that would take food below one season's need of the hall's dwarves (or a constant per dwarf) is skipped. The order's status then says "kept for eating: food 40 of 50 needed".
- Optional: the "Food is running low" alert names the biggest food user when a standing order has used food in the last few days: "Food is running low: Still #1's brew order took 72 plants this week."

## Spec

- `docs/02-systems/12-workshops-and-professions.md`: a new § "Food kept for eating", next to § "Cloth kept for dressings", with the reserve and its status line.

## Tests

- A unit test: a `maintain` brew order with food stock at the reserve is skipped with `material_kept`, and the status line says why.

## Decision

The warning, not a reserve. The still keeps brewing the last plants when its order says so; the hall
is told whose order eats the food. A reserve would quietly overrule a standing order the player
gave, and a hall short of drink also suffers, so this is a trade-off for the player to make
(`docs/fun-features.md`, "The brew-everything famine"). No simulation change: world hashes stay as
they are, and no paired sweep is needed.

The daily standing alert (24 § Announcements and the log) comes while the edible units are fewer
than a season's eating and a standing order turns food into what is not food. It names the order,
its workshop and the input it takes, and focuses the workshop: "Food is running low: 40 left, and
the hall eats 49 a season. The brew drink order at Still #1 takes plants: [o] lower or remove it."
