# T-1928 — Cutting a way down a cave is work in the dark

**Closed:** 2027-01-01.

**Source:** [play-test 73](../../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** improvement · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** done

## What happens

My pit broke through the roof of the first cavern. Its floor lay five levels lower. It took eight days and five tries to get there: a stair that ended over open air, a bridge that nothing held, a stair one tile beside the rock. Each refusal was right and said what to do. But to choose the place I had to remember five levels, because one shows at a time.

![Winter of Year 1: the cave under the hall, seen at last](../../../reports/audits/2026-12-31-playtest-73/06-cave.webp)

## What could be done

While the Stairs tool is held, the status row says what lies under the cursor, level by level, as far as the hall has seen it, down to the first floor: "Below: rock to z19, open air z18, cave floor z17." Where a stair would end in the air it says so before the click: "A stair here ends over open air at z18."

What is not discovered stays "not seen yet".

## Done when

Tests hold the line over rock, over a cave's air, over its floor and over ground nobody has seen. With it a player finds, without changing the level, a column where the stairs reach the floor.

## Built

While the Stairs tool is held the status row begins with what lies under the cursor, down to the first floor: "Below: rock to z20, open air z19 to z18, cave floor z17." A stair that would end in the air says so before the click, "A stair here ends over open air at z18."; so does a shaft one column wide, between its two corners. The words are for rock, soil, built wall, open air, water, magma, floors, stairs, ramps, trees, boulders and fortifications (24 § Input model, The way down; `src/ui/stair-column.ts`).

What nobody has seen is "not seen yet", whatever is there. A test reads an unseen cave and solid rock beside it, and the line is the same: "Below: not seen yet."

The message after the click named the level of the stair; it names the level of the air now, as the line before it does.

## Measured

- 3.4 µs a call (20,000 calls down a whole column): nothing against a frame of 16 ms.
- In the play-test's save of Winter 21 (`15-wi21-cavern`), from z22, columns where the floor of the cave lies three, four or five levels down are found by moving the mouse alone.
