# T-1332 — Stocks: fold the repeated level ("log ▾ log"), and Ctrl+A in the filter field

**Closed:** 2026-12-18, in a91fc1467.

**Source:** T-1318 (play-test 22, finding 9) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1318 fixed the move-to-depot picker's marks, its click and its filtered counts, but left two smaller things from the play-test:

- A category that holds only the one type of its own name shows twice: "log ▾ log", "figurine ▾ figurine", "statue ▾ statue". Folding it into one row moves every Stocks tree's node ids and depths, so `test/unit/ui/t738-stocks-like-stacks.test.ts`, `t742`, `t332` and the Stocks goldens move with it; that was more than T-1318.
- The filter field ignores Ctrl+A (select all); Backspace works.

## What to do

- Show such a category as its type's row (its id stays the category's, so expansion and picks carry over), and re-record the Stocks expectations after looking at them.
- Ctrl+A in a panel filter selects the field's text, so the next key replaces it (the shared `PanelFilter`).

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Stocks.

## Tests

- UI unit tests: a filtered "willow" tree has one log row; Ctrl+A then a key replaces the filter.

## Progress

- 2026-12-18: done. A category whose only stocked child is the one type of its own name is drawn as that type's row under the category's id (`log`, `figurine`, `ring`, `seed`, `drink`, …), opening straight to the stacks; its depot pick acts as the type's (no rot left behind). `Ctrl+A` in the shared `PanelFilter` selects the text (drawn inverted), the next character replaces it, `Backspace` clears it; the browser's own select-all is swallowed. Test: `test/unit/ui/t1332-stocks-fold-and-select-all.test.ts`. Screenshots (1920 × 1080, graphics then glyphs): `out/t-trade-2-shots/{before,after}-{graphics,glyphs}-{stocks,filter-willow,ctrl-a}.png`.
