# T-1842 — "No free axe" beside five axes

**Source:** [play-test 61](../../reports/audits/2026-12-27-playtest-61.md), finding 3 · **Kind:** bug · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I had three battle axes forged for a squad and set its weapon to axe. The list of weapons said "axe (5, all tools)". The squad's page said "No free axe: order one at a forge", for nearly six days, and the six kept their copper maces. When I took Woodcutting off everybody, five of them had iron axes within five days.

It matters: the odds against the iron boar were 13 of 48 with the maces and 12 of 17 with the axes.

## Cause

- `src/systems/combat/equipment.ts` (about line 487): a pick or an axe is kept from a squad while any dwarf with the labour lacks one. Newcomers come with Woodcutting on, and one who never fells a tree never fetches an axe. In a hall of 45 there is always such a one. Ordering more axes helps only when there is one for every such dwarf.
- `src/ui/panels/military.ts`, the line with `stock.free - stock.tools - stock.training <= 0`: every axe is a tool, so the page says "No free axe" however many lie there.

## Ideas

1. As many axes are kept back as there is felling to do, two at least, and not one for every dwarf with the labour.
2. What is forged as a battle axe is a weapon, and no worker takes it.
3. The page tells the truth: "5 axes lie in store, and are kept for 3 woodcutters who have none."

**My pick:** 1 and 3.

## Done when

With five free axes and three woodcutters without one, a squad set to axes gets at least two within `REEQUIP_CHECK_DAYS`, and the page says for whom the others are kept. The same for picks.

## How to reproduce

`s22-su10-y5-steel` in the main checkout's `out/t-playtest-61-saves/`: [m], The Cold Bolts.
