# T-1090 — The graphical map's frame at 4× on the reference fortress

**Source:** T-1075's measurement ([report](../../reports/audits/2026-12-10-graphics-moving-pass-and-snow.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

With the game at 4×, every creature in view moves each frame. On the reference fortress the frame takes 9.6–11.1 ms in Chromium on GitHub's runners, past the 8 ms budget: the composer draws about 1,000 moving ops (6.3–7.5 ms) and the moving pass takes 3.0–3.4 ms. The still frame draws 84.

## What to do

- Profile the `played` case of `test/perf/graphics-frame-page.ts` (the game at 4×, no snow). Find what the 1,000 ops are: the creatures' pictures and their redraws of the standing pictures around them, the silhouettes, the effects.
- Cut the composer's cost of a moving picture: fewer redraws (a creature's redraws clipped tighter, or none where nothing stands in front), or the boxes merged before they are drawn again.
- Keep the pictures pixel-exact (the measurement compares every tenth frame against every layer's own blit).

## Tests

The frame measurement's `played` case on the reference fortress within 8 ms on two runs; a unit test for any change to what the moving pass draws.

## Progress (2026-12-10, branch t1090-frame-4x)

Still open: the 4× frame is about a third shorter but takes 8.7–10.3 ms on GitHub's slower runners ([the measurement](../../reports/audits/2026-12-10-graphics-frame-at-4x.md)). Done:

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

