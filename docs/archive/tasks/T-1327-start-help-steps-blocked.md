# T-1327 — Help › Start's steps 4 and 6 lead to orders that wait or harm

**Closed:** 2026-12-17, in 69a4a9408.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** open

## Why

Help › Start is the only in-game guide to a first fortress, and I followed it step by step. Two of its eight steps led to orders that never finished or did harm, with no hint of why:

- **Step 6, "order beds, place them [b]".** The Bed ×4 order waited all game: "Bed · cloth kept for wounds (5)", later "waiting for cloth or wool (0)". By T-778 this is the design: with five linen, the embark's cloth is all kept, and that is logged as a fun trade-off. But the step does not say so. Nor does it say that the wagon's three beds are already there to place, or that a straw pallet is the bed you can make without cloth.
- **Step 6, "A hearth [b > Special]".** The hearth needs 3 blocks and a log. Blocks need a mason's workshop and a Blocks order. Step 4 names only a carpenter's workshop and a still. I found the chain from the build list's "needs 3 blocks", then the orders search.
- **Step 4, "a still first".** This step led straight into finding 1 (the still's brew ate the food); see `T-1323-brew-order-eats-embark-food`.

## What to do

Rewrite the two lines. Keep them short:

- 4: "Workshops: [b] Workshops, then orders with [o]. A carpenter's and a mason's workshop first. A still brews plants you could eat: farm first."
- 6: "Home: place the wagon's beds [b > Furniture], draw a Bedroom over them. New beds need cloth or wool, and the first ten cloth are kept for wounds. A hearth [b > Special] (3 blocks from a mason) makes a hall…"

## Spec

- `src/ui/strings.ts` `ui.help.start.4` and `ui.help.start.6` (and `docs/04-implementation/ui-screens/` help text, if it quotes them).

## Tests

- The strings check, and the Start tab's UI test text.

## Decision

Step 4: "4. Workshops: [b] Workshops, then orders with [o]. A carpenter's and a mason's workshop first. A still brews plants you could eat: farm first." Step 6: "6. Home: place the wagon's beds ([b] Furniture), draw a Bedroom over them. New beds need cloth or wool, and cloth is kept for wounds. A hearth [b > Special] (3 blocks from the mason) makes a hall where dwarves sit and talk; [e] Mood says what they miss."

## Progress

Done on branch t-newplayer-fixes: src/ui/strings.ts, panels.md; t332 and t280 expectations follow the text.
