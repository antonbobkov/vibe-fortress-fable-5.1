# T-1090 — The graphical map's frame at 4× on the reference fortress

**Closed:** 2026-12-12, in 16f9fe8e.

**Source:** T-1075's measurement ([report](../../../reports/audits/2026-12-10-graphics-moving-pass-and-snow.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

With the game at 4×, every creature in view moves each frame. On the reference fortress the frame takes 9.6–11.1 ms in Chromium on GitHub's runners, past the 8 ms budget: the composer draws about 1,000 moving ops (6.3–7.5 ms) and the moving pass takes 3.0–3.4 ms. The still frame draws 84.

## What to do

- Profile the `played` case of `test/perf/graphics-frame-page.ts` (the game at 4×, no snow). Find what the 1,000 ops are: the creatures' pictures and their redraws of the standing pictures around them, the silhouettes, the effects.
- Cut the composer's cost of a moving picture: fewer redraws (a creature's redraws clipped tighter, or none where nothing stands in front), or the boxes merged before they are drawn again.
- Keep the pictures pixel-exact (the measurement compares every tenth frame against every layer's own blit).

## Tests

The frame measurement's `played` case on the reference fortress within 8 ms on two runs; a unit test for any change to what the moving pass draws.

## Progress (2026-12-10, branch t1090-frame-4x)

Still open: the 4× frame is about a third shorter but takes 8.7–10.3 ms on GitHub's slower runners ([the measurement](../../../reports/audits/2026-12-10-graphics-frame-at-4x.md)). Done:

- **The composer** draws a frame over the last one in the 8 × 8 px cells the changed pictures reach, under one clip, not in boxes joined round them. It does this with many buried pictures too, which the 4× case has: before, that frame was drawn whole every frame. 347 ops drawn a frame, not 1,068.
- **The renderer** leaves out the moving pictures outside the view (1,136 listed became 622).
- **Silhouettes** are made from each creature's kept body, on canvases let go by others of their size.

| Runner (its still frame) | Base at 4× | Change at 4× |
|---|---|---|
| fast (2.3–3.2 ms) | 9.01 ms (still 2.80) | 6.15, 6.58 ms |
| slow (4.0–4.7 ms) | 16.31 ms (still 5.90) | 8.68, 8.93, 9.96, 10.04 ms |

Left to do (V8's profile of the 4× frame, 6.9 ms on a fast runner, `measure.yml -f perf_env=GRAPHICS_PROFILE=1`):

- Canvas draws take 2.2 ms (about 750 a frame: the ops, the layers' parts, the final blit). Fewer of them: the frame blitted only where it changed, or the layers above the base drawn into one canvas.
- The moving pass takes 1.7–3.2 ms: the creatures' and the effects' layers asked on every mover's tiles each frame.
- Silhouettes' pixels put take 0.3–0.9 ms, and the tinted frames made 0.4 ms.


## Progress (2026-12-10, branch t1051-alloc)

Still open, at low priority: the 4× frame is within 8 ms on fast runners and 7.1–7.7 ms, with frames over 8, on slower ones ([the measurement](../../../reports/audits/2026-12-10-graphics-frame-allocations.md)). GitHub's runners differ by about 1.5×, more than the gap. Against its own still frame the 4× frame takes 2.1–2.3 times it, in the base and the change alike. Done:

- **Fewer objects a frame**, a third fewer bytes allocated (most of what the 4× cases still make is the simulation's: [a follow-up](T-1103-spatial-query-allocations.md)).
- **The played fixture's lighting-step frames at 4×** make their tinted frames over the frames their layers are built in: 19–22 ms became 12–13 ms on a runner of the same speed.
- **The one-pixel read stays.** The 1.1–2.4 ms of `getImageData` in the 4× frame's profile is the measurement's own read after each frame, its fence that the GPU has drawn it. The canvas backend reads only in a held view's frames and while it makes the new view ready.

| Run (still frame) | At 4× | Frames over 8 ms of 60 | In a snowfall | Played fixture at 4× (longest) |
|---|---|---|---|---|
| base (3.57 ms) | 7.32 ms | 13 | 7.80 | 6.18 (22.4) |
| change (2.29 ms) | 5.33 | 0 | 5.54 | 3.94 (9.4) |
| change (3.42 ms) | 7.12 | 8 | 7.21 | 5.25 (17.7) |

Left to do: canvas work is most of the frame (`drawImage` 2.2–2.9 ms a frame, silhouettes' `putImageData` 0.4–0.7 ms), then the moving pass's walk of the cut's tiles.

## Progress (2026-12-12, branch t1090-frame-4x, pass 2)

Closed: the 4× frame at zoom 3 on the reference fortress takes 7.77 and 7.17 ms on two runs (still frames 5.83 and 4.73 ms), and at zoom 4 4.7–6.0 ms on every run, 0 pixels differ ([the measurement](../../../reports/audits/2026-12-12-graphics-frame-at-4x-pass-2.md)). Done:

- **Tinted frames on shared pages** (`tint-sheet.ts`), put once a page before the frame draws from them: no canvas made per tinted frame. The played fixture's frames that tint 76–83 frames again take 10.4–11.9 ms, not 11.9–13.8.
- **The measurement** times the world's ticks before each 4× frame, and adds zoom 4. Play-test 6's 26 fps at 4× is the simulation: the ticks take 6–7 ms a frame in Chromium, about 9.3 ms each in Node, with a hauling tick of 40–220 ms every 50 ([T-NEW reference-4x-ticks](../../work/T-1153-reference-4x-ticks.md)).
