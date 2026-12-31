# Changing level: half the map showed an old picture

**Date:** 2026-12-31 · **Build:** 245891f79 before, `t-level-switch` after · **Tools:** Chrome without a window, 1920x1080, every frame recorded, once with a real graphics card (GTX 1050 Ti) and once without

## The answer

1. **It was real, and a player with a graphics card saw it.** The cause was the order of drawing, not slow drawing.
2. **It was never two levels at once.** The game kept each level's picture from your last visit. When you came back it showed that old picture first and then replaced it, at most four pieces a frame. Leave a level in winter, come back in spring, and the snow turned to grass in patches for 0.4 seconds.
3. **It is mended.** The level you leave now stays until the new one is ready as it is today, and then the whole map changes in one frame.
4. **The cost:** the new level comes a little later: 17 ms in the old hall with a graphics card, 61 to 79 ms in a young hall or without a card, and 154 ms zoomed out at 4x speed (the middle of 14 changes each). In return it is right when it comes, where that used to take 0.3 to 0.9 seconds.

![Before: the snow of the last visit goes in patches](2026-12-31-changing-level/thaw-before-gpu.webp)

![After: the level left stays, then the new one is whole](2026-12-31-changing-level/thaw-after-gpu.webp)

## What the game draws after a change of level

**By a key, the wheel or the level gauge.** The old level stays, frozen, while the new one is prepared out of sight. Then the map changes in one frame. The small map, the gauge and the bottom line show the new level from the first frame, before the map does. That was so before, and I left it.

**What was wrong.** "Prepared" meant only the pieces that had never been drawn. A piece from an earlier visit counted as ready, however old. Most pieces are old after a while away: a change to one tile marks its piece on every level. In the old hall, after half a minute of play, 116 to 120 of the 120 pieces in view were old.

**Two more faults of the same family, both mended:**

- **A short jump to another level** (`Home`, an alert near by) showed the *old* level at the *new* place for 0.1 to 0.4 seconds. It is now drawn at once.
- **A jump on the same level** (a click on the small map) also began with the picture of the last visit, and was patched for 0.56 seconds in my film. What the jump brings into view is now drawn as it is today, in the first frame.

## The light

The owner saw a level darken gradually on the first visit at night. T-1832 mended that on 2026-12-27. I filmed it again with the graphics card in a young hall: noon, night and the three hours of dusk, first and second visits, 14 changes in all. Each changed in one frame, and nothing on the map changed afterwards. There is no flicker of light.

## How long it takes

From the key to the new level, with the game running, 14 changes for each number. "Right" is when no old piece is left.

| Case | Before: shown | Before: right | After: shown | After: right |
|---|---|---|---|---|
| Old hall, graphics card | 228 ms (longest 460) | 923 ms (1679) | 245 ms (503) | 245 ms (503) |
| Old hall, no graphics card | 221 ms (496) | 875 ms (1349) | 300 ms (488) | 300 ms (882) |
| Young hall, graphics card | 83 ms (381) | 276 ms (696) | 144 ms (345) | 144 ms (442) |
| Old hall, zoomed out, 4x speed, graphics card | 244 ms (1087) | not within 2.2 s | 398 ms (633) | 462 ms (over 2.2 s) |

The numbers are middles; the longest is in brackets. "Right" can still come later than "shown" when the world changes while the level is being prepared. Such a piece is one step old, a fraction of a second, and I saw none of it in the films.

**The largest part** is painting the new level's pieces out of sight: about 80 of 195 ms in one change taken apart frame by frame. Making the finished frame ready takes about 65 ms, most of it waiting for the next frame. Working out what to draw took about 15 ms there, because much had been prepared before the key. I gave the painting the time that frames had left over, which won back most of what the mend cost in the old hall (125 ms at first, now 17).

**Jumps** (one film each, no graphics card):

| Jump | Before | After |
|---|---|---|
| Near, another level | right at 139 ms; zoomed out 209 | 25 ms; zoomed out 38 |
| Near, another level, a day later | 162 ms; zoomed out 408 | 49 ms; zoomed out 159 |
| Far, another level, a day later | 48 ms; zoomed out shown at 116, right at 1579 | 68 ms; zoomed out 185 |
| The small map, same level, after the thaw (graphics card) | shown at 35 ms, right at 561 | 78 and 95 ms |

So one frame of a far jump can be longer than before: 191 ms at the worst, zoomed out, where it was 128.

**A usual frame is the same**, as far as I can measure. Old hall, graphics card, both builds in turns on one computer:

- **Paused:** the drawing works out nothing new in either build and takes 1.04 ms a frame before, 1.05 after. All the page's work together was 2.8 to 5.0 ms before and 3.2 to 5.5 after. That is too noisy to show a difference under half a millisecond, as other programs were running.
- **Running at 1x:** 7.2 to 8.5 ms before, 6.5 to 8.2 after. **At 4x:** 11.6 to 11.9 before, 11.7 to 12.3 after (four runs each).
- **Fast panning** with `Shift` and an arrow at 4x: 95 of 100 frames within 30 ms before, within 29 and 31 after.

**GitHub's own measurement**, without a graphics card, three runs each: the new level is shown after 124 to 137 ms before and 154 to 181 after (middles), and the slowest came after 490 to 581 ms before and 429 to 464 after. The runs landed on different processors, so read this as a rough check.

## Not mended

- **Slow panning** (an arrow held, a drag) onto ground seen long ago still shows the old piece first at the edge of the screen. I know this from the code and did not film it. Drawing those at once could make panning uneven.
- **A short fade between levels** would be a choice of look. I built none, and with the change whole in one frame I see no need for one.

## Found on the way

- **The graphics measurements on GitHub had not run since 2026-12-26.** They stopped at one import that only the game's own build understood. Mended here.
- **With them running again, drawing the art at the start is over its budget:** 1.5 s allowed, 1.66 to 1.95 s in three runs without my change. It is not from the level change. See [the task](../../docs/archive/tasks/T-1901-atlas-build-over-budget.md).

## What I did not check

- A display of more than 60 frames a second, a weak laptop's graphics, Firefox and Safari.
- A person's eye. The films are frames compared with the picture at the end.
- An alert's own key. `Home` and the small map stand in for it, as all of them move the view by the same call.
- A change of level while the hall is under attack with everything moving, beyond the paused frames of the horde in the pictures.
