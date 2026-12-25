# T-1630 — 33 warriors fight from one tile of a gateway, so a narrow gate is no defence

**Closed:** 2026-12-25.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 5 · **Severity:** to decide · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

The gateway is a passage one tile wide with a drawbridge, a gate and a door: the thing that a builder of fortresses believes in. In the siege with the gate open, 33 goblin warriors stood on one tile of it and struck from there. Nothing in the picture or the panels says that they do. A player sees one goblin and an arithmetic that does not fit.

## Why

22 § Crowding: beyond two on a tile each creature adds 25% to the time a blow or a step takes, and no more than 100% in all (`CROWD_FREE`, `CROWD_STEP_PERCENT`, `CROWD_MAX_PERCENT` in `core/path-constants.ts`). After the sixth, the next comes free: 33 on a tile strike as often as 16 or 17 who stand at ease. The comment there calls the three numbers unmeasured.

The same holds for our own, and dwarves stacked in the hearth hall were as strong for it. So the change is not plainly for the player.

## How to reproduce

`A06-gate-open` in `out/t-playtest-43-saves/`: squads on hold behind the gate, and look at the gateway on Summer 27.

## What to do

1. Measure first, in the gatehouse arena of the hold-or-pursue report: no cap; and a cap on **who may strike** from one tile (four, say), the rest wait their turn.
2. My pick is the second. It is easy to say ("four can fight from one tile"), it makes a gate worth building, and it leaves walking as it is.
3. Whatever is picked, a stack's label says how many stand there and how many of them can strike.

## Done when

The arena gives the price of each, and one is chosen or the rule is kept on purpose and written in the help for gates.

## Decision

2026-12-25 (orchestrator): Measure both in the gatehouse arena, after the work on hold in a siege has landed. The aim is that a narrow gate is worth building. If a cap on who may strike from one tile does that without making raids harmless, take it, for both sides, and let the stack's label say it.
