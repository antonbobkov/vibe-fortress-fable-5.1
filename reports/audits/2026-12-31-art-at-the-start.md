# The art at the start: nobody waits for it now

**Date:** 2026-12-31 · **Build:** 3ae272660 before, `t-atlas-start` after · **Tools:** Chromium without a window on GitHub's runners, 1920x1080, the release build, the reference fortress (80 dwarves). Before and after always ran on the same machine, in turns, two rounds of three fresh pages

## The answer

1. **Whoever pressed Continue as soon as the menu was up waited 2.7 to 2.9 seconds for the hall, and 4.5 to 4.8 on a slower machine. It is 1.2 to 1.3 now, and 2.0 on the slower one.** The game used to draw all its 13,000 pictures before it was ready. A hall's first view needs about a hundred. So the art was about half of the wait, 1.5 of 2.8 seconds, and what is drawn of it once the game is ready is now 0.07.
2. **Whoever looks at the menu for some seconds first notices nothing.** The wait was hidden behind the menu, and the hall comes in 0.7 seconds (1.2 on the slower machine) as before.
3. **Not a pixel is different.** All 25,258 pictures were compared with the old ones, drawn in order and drawn in a shuffled order.
4. **The art went over its budget because there is more of it,** nearly all creatures. Nothing in the drawing had become slower.

| From the click to the hall | Before, faster machine | After | Before, slower machine | After |
|---|---|---|---|---|
| At once, nothing in the browser's cache | 2.87 and 2.78 s | 1.32 and 1.33 s | 4.82 and 4.54 s | 2.04 and 2.03 s |
| At once, from the cache | 2.70 and 2.72 s | 1.25 and 1.24 s | 4.72 and 4.48 s | 2.02 and 1.98 s |
| At once, nothing cached, a slow line (1 MB a second) | 3.24 and 3.26 s | 2.79 and 2.81 s | 5.18 and 5.13 s | 3.51 and 3.50 s |
| After six seconds on the menu | 0.73 and 0.74 s | 0.73 and 0.74 s | 1.24 and 1.23 s | 1.25 and 1.28 s |
| `F6` from glyphs, the first time | not measured | not measured | 3.26 and 3.24 s | 0.64 and 0.56 s |

Each number is the middle of three pages, one for each round. The faster machine is an AMD EPYC 9V74, the slower an AMD EPYC 7763. Both ran the change before its last trims of the drawing, which can only have made it quicker.

## Which art grew

The last commit within the budget is d2b4d091e of 2026-12-17. On one machine it drew 10,606 pictures in 1.12 to 1.28 s, and the base draws 13,212 in 1.64 to 2.13 s. By batch, the mean of two rounds:

- **four-legged creatures:** 89 to 213 ms (754 to 1,371 pictures), the most of all
- **monsters:** none to 120 ms, a new batch
- **people:** 123 to 181 ms
- **other creatures:** 105 to 144 ms
- **workshops:** 300 to 332 ms, still the dearest batch; the pyre alone is a tenth or so of it on my computer
- **goods:** 80 to 95 ms; every other batch grew by 8 ms or less

The table of figure sizes that came on 2026-12-26 is not the cause: the commit before it is as slow.

## Was the page stuck?

Hardly by the art. On the menu it was drawn in short pieces, so the menu went on answering, but the hall had to wait for the last piece. The one long stop is another thing: opening the saved hall holds the page for about 0.7 s (1.2 s on the slower machine), before and after. I left that alone.

## What was done

- **A picture is drawn when something first wants it.** What wants it gets it in the same frame, so nothing is ever shown missing.
- **The rest is drawn when there is time:** on the menu while the game is still loading, then at the end of each frame until that frame has taken 8 ms. A frame that took longer draws none.
- **All the art together is 16 to 18% less work,** timed at one go in turns with the base on four kinds of machine. The light of pixels hidden behind others is no longer worked out, and lighting and outlining go over the drawn pixels alone instead of the whole frame.

**No stutter came of it.** The hall was turned four times and taken three levels down and up right after its first picture. The most art drawn in one frame was 14.4 ms, once; 7 to 10 ms is usual. Long frames are as many as before. The frame measurements of the graphics suite are no worse, and the art takes 2 MB more memory (50 instead of 48).

## What is not better

- **`F6` stops the game for longer in one piece.** The picture comes in 0.6 s instead of 3.2, but the longest stop is 0.51 to 0.58 s where it was 0.39 to 0.42. It happens once, at the first switch in a page.
- **The rest takes longer to finish.** After a click at once, some pictures were still not drawn 17 seconds into the hall, because only spare time is used. One that is wanted sooner is drawn then.

## The budget

The 1.5 s stays for all the art drawn at one go, as a check on how much work it is. The base missed it 7 times out of 16, the change never. But on the EPYC 7763 it is close: 1.46 to 1.53 s, and it passes partly because the limit grows when that machine is having a slow moment. The mean on each machine, before and after: 1.80 and 1.49 s (EPYC 7763), 1.69 and 1.39 (Xeon 8573C), 1.36 and 1.15 (EPYC 9V74), 1.21 and 1.01 (Xeon 6975P-C).

**What remains is the art itself:** some 13,000 pictures at about a tenth of a millisecond each, with no single costly step left. A few hundred more pictures will bring the check over the limit on that machine again. The limit should then be raised, because no player waits for this any more. What a player waits for has its own limit now: 150 ms of art between the game being ready and the hall's first picture (measured: 66 to 73 ms, and 93 to 118 on slow machines), and never more than 16 ms in a frame after it. `test/perf/art-at-the-start.spec.ts` checks both.

## Not checked

- a real graphics card, a real slow computer, Firefox and Safari
- a new game: only Continue was timed
- `F6` on the faster machine
