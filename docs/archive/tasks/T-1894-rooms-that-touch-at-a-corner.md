# T-1894 — Two rooms that touch at a corner are open to each other, and no door fits there

**Closed:** 2026-12-31.

**Source:** [play-test 68](../../../reports/audits/2026-12-30-playtest-68.md), finding 6 · **Kind:** words, or a rule · **Severity:** low · **Size:** S · **Status:** done

## What was seen

The corner of the kitchen touched the corner of the hall. The hall's panel said "not enclosed" and drew a red cross there. That is the rule: a room's border is counted in all eight directions ([14](../../02-systems/14-buildings-and-rooms.md) § Rooms). A door there was refused: "needs walls on two opposite sides". So the panel shows a gap, the cure one thinks of first does not work, and nothing names the one that does: a wall on one of the two tiles.

## Proposal (pick one)

1. **Say it.** At a gap that leads out only by a corner, the panel says "Open at a corner: build a wall there". My pick.
2. **Close it.** Corners do not open a room. Fewer surprises, but it changes which rooms count as enclosed, so it needs a paired sweep.

## Done when

The owner has chosen, and a test holds it. Picture: `out/t-playtest-68-shots/08-door-refused-at-the-corner.webp`.

## Decided

By the orchestrator (2026-12-31): way 1, the words.

## Progress

Done on `t-newcomer-mends` (2026-12-31). The rule is in [`panels.md`](../../04-implementation/ui-screens/panels.md) and [14](../../02-systems/14-buildings-and-rooms.md) § Rooms.

- A room that is open only at a corner says "Open at a corner: build a wall there", or "Open at 2 corners: build a wall at each". Which rooms count as enclosed did not change.

**Tests:** `t1894-a-gap-at-a-corner` (the wall the line asks for closes the room), `u07-zones`. Taken out, the test fails.
