# T-1841 — A dig that shuts the digger in

**Closed:** 2026-12-28, in 031297486.

**Source:** [play-test 61](../../../reports/audits/2026-12-27-playtest-61.md), finding 2 · **Kind:** interface · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

A pit with four ramps. I drew a box over the rock round the ramps, to have the brimstone in it. The line said "Dig: 16 designated, 4 skipped (4 ramps kept ...)", and I took that to mean the way out was safe. A ramp leans on the wall beside it, so when that wall is dug the ramp leads nowhere. The Thane stood in the pit. The next word was "Frida Oakhand is dying of thirst, shut in at (69,60,z9) with no way to drink".

She was brought out three days later, after a floor over a gap and a stair. The advice in Look, "build a stair up from below, [b] Constructions", cannot be followed by one who is shut in: it takes a block or a log, and she had neither.

The rescue was also the best hour of the season. The danger should stay. What is missing is one line in time.

## Cause

- The rule of the ramp: `docs/02-systems/22-pathfinding-and-spatial.md`, § on ramps.
- The dig box counts the ramps it keeps and does not look at the walls they lean on.
- The alarm for one who is shut in waits for thirst to be critical.

## Ideas

1. The box says it before the click: "4 ramps lose the wall they lean on: no way up from here."
2. The first dwarf with no way home is named when it happens, as a note with the place, and not when he is dying.
3. The miner digs the last wall by a ramp from above, or not at all while he stands below.
4. One who is shut in may pile up the stone that lies there for a step: slow, and it costs the stone.

**My pick:** 1 and 2.

## Done when

A box that takes the last wall of a ramp says so. One who is shut in is told within an hour. The day of the thirst still pauses the game.

## How to reproduce

`s23-su10-y5-thane-shut-in` (the alarm) and `s24-su11-y5-thane-thirst`, in the main checkout's `out/t-playtest-61-saves/`.
