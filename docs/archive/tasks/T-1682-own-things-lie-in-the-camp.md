# T-1682 — What was stolen from us comes home without anybody fetching it

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 3 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

A thief took five iron bars, and I sent a sneak to fetch them from Thorn's Spite. The log: "It brings nothing.", then "A line of the grudge book is struck. Home again: 5 iron bars." The tale: "There was nothing to show for it." In the tale's pictures the party never went inside the stakes. The bars came home by themselves.

This was the first raid I really wanted, and its end was the flattest.

## Why

Our own things are not in the fight at all. After it, `comeHome()` in `src/systems/sorties/road.ts` hands them over: all of them when the camp is won or empty, else as many as `oursToTake()` finds room for. "In and out unseen" is enough, whether anybody went in or not.

## How to reproduce

`d-su15-send2` in `out/t-playtest-46-saves/`: sneak to Thorn's Spite.

## What to do

1. Lay our own things in the hoard as goods of the fight, marked as ours. A sneak goes for them first.
2. Only what was carried out comes home, and the tale says it: "They came away with our five iron bars."
3. A sneak with nothing to go for should say so on the send screen, before it is sent.

The things of ours lost in the very fight stay as they are now.

## Done when

A test: a sneak that never enters brings nothing of ours. One that reaches the hoard does, and its tale names it.
