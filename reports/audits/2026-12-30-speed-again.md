# The speed of large halls again

In calm, in fights, in the five panels and at the season's save, large halls are as fast as they were on 2026-12-29; but the first eight
in-game hours of a Hearth alarm had become some 20% slower a tick in a Year 6 hall with many doors set to lock. That is mended, and
three older costs with it: such an alarm now takes less time than it did on 12-29, and the longest stop at an alarm in the Year 12 hall
fell from 105 to 42 ms.

## The table

"12-29" is `bf61c49d7`, "before" is `a2311fdfa` (12-30), "mended" is `8f3d1b728`. Milliseconds; lower is better. Each row was measured
in one job on one machine, so compare along a row, not down a column.

| | Hall | 12-29 | Before | Mended |
|---|---|---|---|---|
| A tick in calm, mean | `s46`, Year 6, 76 dwarves | 5.04 | 5.09 | **4.03** |
| | `s32`, Year 12, 106 dwarves | 4.24 | 4.28 | 4.11 |
| A tick in the alarm's first 400, mean | `s46` ¹ | 5.87 | 7.07 | **4.87** |
| | `s46`, every door set to lock ¹ | 6.38 | 7.63 | **4.97** |
| | `s32` | 11.09 | 11.17 | **5.55** |
| The alarm's own tick | `s46` ¹ | 14 | 16 | 16 |
| | `s46`, every door set to lock ¹ | 14 | 29 | 31 |
| | `s32` | 105 | 104 | **42** |
| The tick after it | `s32` | 53 | 51 | 49 |
| A tick in a large fight, mean | `t19`, 97 dwarves | 4.17 | 4.16 | 4.10 |
| | `s35`, a horde | 7.30 | 7.34 | 7.23 |
| A frame, game running: units | `s46` | 11.0 | 10.6 | not timed |
| — stocks | `s46` | 12.2 | 12.0 | not timed |
| — orders | `s46` | 8.6 | 8.6 | not timed |
| — military | `s46` | 9.6 | 9.7 | not timed |
| — threats | `s46` | 10.0 | 9.9 | not timed |
| The frame with the season's save | `s46` | 175 to 212 | 181 to 203 | not timed |

¹ The world itself is not quite the same on 12-29 and after it here, since the rule for these doors changed between them. The rise is still
the code's: it lies wholly in every tenth tick, when the doors are judged (4.7 ms, then 14.0, now 4.9). The other nine cost the same.

By pairs of passes, 12-29 against before: calm +0.6% (-0.8 to +2.6) in `s46` and -1.1% (-6.5 to +2.1) in `s32`; fights -0.1% (-2.1 to +2.4)
and -0.2% (-2.2 to +1.7). Before against mended, over 2,000 ticks from the alarm: -22.8% (-25.2 to -20.6) in `s46`, -38.9% (-42.5 to -31.6)
in `s32`; in calm -19.4% (-20.7 to -18.5) in `s46`.

## What was slow, and what was done

1. **New since 12-29: who stands beyond each door.** While doors wait to lock, the game asks every 10 ticks which dwarves are still
   outside each. That searched the whole hall each time (some 9 ms). The answer is now kept until something changes the ways of the
   map: `Map3D.wayWrites` counts those changes.
2. **Old: each dwarf's way to a shelter** when the alarm sounds. All of them now share what they learn of the ground, and the costly
   questions are asked only of a tile that is nearer than the best one found.
3. **Old: the ground round a shelter**, searched each tick for each shelter outside the hearth's hall. Kept in the same way as 1.
4. **Old, and in calm too: goods that wait for a bin.** Every 10 ticks each asked its stockpile for an empty tile, one after another
   (14 ms in `s46` on the desktop). The stockpile is now asked once.

The two costs named beforehand: the search for who holds which gate is number 1. Under an alarm with every door set to lock it is
still made once, on the alarm's own tick, and that tick is 15 to 17 ms longer than on 12-29. The questions whether a squad comes one by one or
is cut off cost nothing that shows in Military's frames.

## The world is the same

No rule was changed. Eight saves were played for 9,000 ticks with every door set to lock and an alarm of 700 ticks in every 1,500, on the code
before and mended: the world's hash at the end is the same in all eight. It is the same in every timed pair of those two as well.
`test/unit/alarm-in-a-large-hall.test.ts` counts the looking; each of its four tests fails with its own mend taken out.

## What is left

- **The tick after an alarm** in the Year 12 hall, about 50 ms: every thirsty or hungry dwarf looks for a drink by a way round
  the foe. As old as that rule. [T-1891](../../docs/archive/tasks/T-1891-the-tick-after-an-alarm.md) says how it could be mended.
- **Choosing a squad's station** is about 0.5 ms a frame dearer than on 12-29 in all three halls (`s46`: 9.3, now 9.9). The cause was not
  looked for.
- **The slowest key** in some of Military's sub-pages took up to 12 ms longer in `s46` and `s45` (armor in `s46`: 38, then 48), and not in
  `s32`. One worst key out of few is a rough measure; the cause was not looked for.

## How it was measured

On GitHub, all sides in turn in the same job, four passes (panels two to four, the save six), the quicker time of each tick kept. Ticks:
2,000 from each save, in node. Frames: the built game in Chromium, 1920 by 1080, in graphics, drawn without a graphics card. Runs 52913316585,
52914116578 (panels, save), 52915714620 (the mend, the hashes). The scripts are on the branch `t-speed-1230-probe`, which is not for master.
In `s26`, `s37` and `s45` the two codes led to different worlds, so their times are not compared with 12-29.

## Not checked

- A whole year on the mended code, and the two oldest halls of the last report (`a00`, `s17`).
- Panels and the season's save on the mended code; only Military during an alarm was timed with it (frames the same).
- The ASCII display, and a real graphics card.
- The merge after `a2311fdfa` (the Deep at the shut door).
