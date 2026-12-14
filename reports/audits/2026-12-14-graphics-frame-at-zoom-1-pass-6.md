# The graphical frame at zoom 1, sixth pass — 2026-12-14

**Task:** T-1115 (sixth pass), with T-1201 · **Branch:** t1115-pass6 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader). The case is `at 4× at zoom 1`: the reference fortress at 1920 × 1080 with the game at 4×, 60 frames, the median of the last 40. The profiled run adds `-f perf_env=GRAPHICS_PROFILE=1`.

## Result

Not within 8 ms yet. The zoom-1 frame:

| Run (still frame) | Zoom 1 at 4× = build + draw | Composer: cells, buried cells | Pixels differ |
|---|---|---|---|
| 49249750430, master before the pass (5.95 ms) | 13.16 = 5.03 + 8.23 | 6.2: 1.1, 3.3 | 0 |
| 49268868986 (4.90 ms) | 10.77 = 4.45 + 6.23 | 4.5: 0.9, 2.1 | 0 |
| 49268875389 (4.40 ms) | 9.66 = 3.76 + 5.54 | 4.1: 0.9, 1.8 | 0 |
| 49272172073, final (5.74 ms) | 11.41 = 4.89 + 6.36 | 5.1: 1.1, 2.4 | 0 |
| 49272176785, final (4.96 ms) | 11.60 = 5.04 + 6.55 | 4.5: 0.9, 2.1 | 0 |

The "cells buried" time is mostly the cells pass's deferred work flushed there: in frames with no buried op it reads 0.1 ms and the compose is the same.

## What changed (kept)

**The flowing light read as its frame changes.** The river's light on the two levels below the view (z 25 and 26, 150–300 moving ops) is buried: each change draws its cells again from the low base up through the levels above. It changed in two frames of three at 4×, not with its own four frames (a frame every `ISO_FRAME_MS`, 7.5 frames at 60 Hz) but with 04's fluid step: in Node, between two frames, 10–40 tiles of each level turned active or settled and others moved a pixel as their level went between 6 and 7. The fluids layer now keeps, per renderer, the active liquid tiles and their levels as the light's frame last changed, and draws the light from them until the next frame of it; mist, smoke and fire are read every frame as before. The buried ops now change once in 7–8 frames.

This is a spec change (23 § Fluids, fire and weather, and § State): for up to one frame of the flow its streaks may lie a pixel off the surface or over a tile that has just settled. The flow already moves only at that cadence, so it reads the same; at 1× the fluid steps at about that rate anyway. The gain is large on the reference fortress.

Measured both ways round (half the difference of the two pairs' "b less a", frame / draw, ms):

| Run | Reference fortress | Played fixture |
|---|---|---|
| 49268868986 | −0.53 / −0.94 | +0.02 / −0.02 |
| 49268875389 | −0.93 / −0.85 | +0.03 / +0.01 |
| 49270267595 | −2.23 / −1.70 | +0.00 / +0.03 |
| 49270272168 | −1.51 / −2.06 | +0.03 / −0.01 |
| 49272172073 | −1.32 / −1.31 | −0.03 / −0.01 |
| 49272176785 | −0.94 / −1.09 | −0.01 / −0.01 |

**T-1201, the pairs' bias.** The pairs compared each side with the reference backend every tenth frame, between the timed frames, and side a's frame always came right after a compare (two of its ten frames, none of b's). The compare now comes after the timed frames. A same-sides pair is reported in every run: within ±0.1 ms on the played fixture, but on the reference fortress it still strays by up to 0.4 ms (+0.38 and +0.14 in the final runs), so a change is measured both ways round, as above. See the [work file](../../docs/archive/tasks/T-1201-gfx-pair-second-side-bias.md).

## Tried and not kept

**The pictures within the cells drawn with no clip.** A picture whose box lies wholly within the marked cells draws only there, so the clip could be lifted for it and set again for the next that reaches past them. Both ways round: +5.21 and +3.71 ms (draw), with 53 clips set a frame (415 pictures without the clip, 220 under it) against 2. Setting a clip of 140 boxes costs about 0.1 ms each time in the software canvas; the clip is set once per pass, as before.

## What the profile showed

The profiled run (49272182396, still frame 7.0 ms, a slow runner) took 14.2 ms: build 6.4 + draw 7.9.

- **Draw:** `drawImage` 4.3 ms of its own, nearly all in `cellsAgain` (489 ops in 140 boxes round the moving creatures, under one clip); `getImageData` 0.8 (the one-pixel read that waits for the frame).
- **Build:** the moving pass (`level`) 4.6 ms: `movingTiles` 2.4 (the creatures layer 1.1), the silhouettes 0.9, the redraws 0.4; the layers built (items hauled at 4×) 0.9; building ahead 0.8; the view 0.5. No function's own time is over 0.6 ms.

What is left is spread thin: the cells' ops under the clip, a moving pass of many small parts, and the blit. The work file lists it.
