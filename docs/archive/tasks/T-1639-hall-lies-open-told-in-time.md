# T-1639 — "The hall still lies open" is first told when the goblins are at the door

**Closed:** 2026-12-25, in 0cb67479e.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I hung a door set to Lock on alert and thought the hall was shut. It was not: my own digging had broken through the hillside behind the still. On Autumn 8 the ambush came in there and two dwarves died. The game did tell me, in the same hour as the alarm: "The hall still lies open at (51,31,z28), on a ramp: a wall or a door on the tile inside it would shut it." In the rush I missed it, and nobody could have built a wall by then.

It is one of the best lines in the game. It comes at the one time when it cannot be used.

## Why

`openHallNews` in `src/ui/open-hall.ts` asks only when the Hearth alert is raised or a raid or siege is announced. The Threats panel is silent too: `threats.openHall()` gives nothing under any other alert.

## How to reproduce

`au8-ambush` in `out/t-playtest-42-saves/` has the line, on the day of the attack. My doors had been set to Lock on alert since the summer (`au1`).

## What to do

1. When the first door is set to Lock on alert, and the hall still lies open somewhere, say so, once: "That door will lock. The hall also lies open at (51,31,z28), …".
2. When a dig opens a hall that could be shut before, say so then. At most once a day, and only once such a door exists.

## Done when

A test for each case, and none for a hall that has no such door.

## Decision

2026-12-25 (orchestrator): Both.
