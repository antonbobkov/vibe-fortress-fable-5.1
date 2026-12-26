# T-1667 — The hearth can never be moved, and the buttons say it can

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 6 · **Severity:** to decide · **Size:** S for the buttons, M for the move · **Needs:** nothing · **Status:** open

## What was seen

The Thane wished for a grander hearth hall. Ours is a clay room of the first week, in the hillside, where every raid ends. So I dug a fine new hall in the sandstone below, and went to move the fire.

- Build offers "Hearth, 3 blocks + 1 log (2)". Placed, it is refused: "the hall already has a hearth".
- The old hearth has "[x] take apart". It asks "Take apart Hearth #1?" I pressed yes, and it was refused: "the hearth is home while dwarves live".

The new hall is Grand, the best room we have, with a table for everyone. The Thane's wish failed at the season's end, because the fire is not in it.

"The hearth is home while dwarves live" is a lovely answer. It comes two questions too late.

## Why

`deconstruct` in `src/systems/buildings/build.ts` refuses a hearth while dwarves live. Neither Look nor the question before it asks first. The Build list does not know that one hearth is the limit.

## What to do

1. Now: with a hearth standing, Build shows "there is already a hearth" in grey, and Look has that sentence in place of "[x] take apart".
2. **To decide: carry the fire.** Placing a hearth in another room of ours moves the old one. The new one is built cold; then one dwarf carries a pan of embers through the hall, whoever is free walks along, and "The fire has come down to the new hall." The old hearth stays as cold stone. Not under an alarm, and once a year at the most.

## How to reproduce

`e-su14` in `out/t-playtest-44-saves/`: the old hearth at (63,27,z28), the new hall round (64,21,z24).

## Done when

No button offers what is then refused, and the owner has said yes or no to the embers.

## Decision

2026-12-25, orchestrator: both. The buttons first. Then carry the fire: the new hearth is built cold, one dwarf carries the embers through the hall, whoever is free walks along, and the old hearth stays as cold stone. Not under an alarm, once a year at the most.
