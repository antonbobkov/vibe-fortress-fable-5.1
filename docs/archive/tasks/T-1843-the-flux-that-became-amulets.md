# T-1843 — The flux that became amulets

**Closed:** 2026-12-28, in 58abd2122, d60a780e7.

**Source:** [play-test 61](../../../reports/audits/2026-12-27-playtest-61.md), finding 4 · **Kind:** gameplay · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I bought five dolomite from the Mountainhome, marked "scarce here", because it is the flux that steel wants, and had steel researched. On Summer 22 the order said "Make steel: waiting for flux stone (0)". The five stones had become three figurines, six amulets and six rings, by an old standing order of mine: at least 40 stone crafts, any material. The next caravan of the Mountainhome is three seasons away.

It is funny once. It also costs the season's aim, and nothing warned of it.

## Cause

A standing order with "any material" takes whatever stone it can reach. `src/systems/workshops/operate.ts` already keeps back what an open order names and what a held idea needs. I had no order for steel open: it cannot be given before steel is researched, and the research itself takes iron and fuel only. So the flux was free for all in just the weeks when I was working toward its use.

## Ideas

1. An order for "any material" leaves alone what is scarce in this valley (the depot already knows it) while anything else is in reach.
2. While something is being researched, what its recipes will need is kept back as for an open order.
3. When it takes such a stone all the same, the log says so once.

**My pick:** 1 and 2.

## Done when

Five dolomite in a hall with other stone in store survive a standing order for 40 crafts, and are there when steel is ordered. An order that names dolomite still takes it.

## How to reproduce

`s20-sp21-y5-forest-fire` in the main checkout's `out/t-playtest-61-saves/` has the five stones; `s27-su21-y5-called-off` has the amulets.
