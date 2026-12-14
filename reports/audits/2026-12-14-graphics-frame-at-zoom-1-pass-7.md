# The graphical frame at zoom 1, seventh pass — 2026-12-14

**Task:** T-1115 (seventh pass) · **Branch:** t1115-pass7 · **Measured with:** `measure.yml -f suite=graphics` (Chromium on GitHub's runners, SwiftShader). The case is `at 4× at zoom 1`: the reference fortress at 1920 × 1080 with the game at 4×, 60 frames, the median of the last 40.

## Result

Within 8 ms on one run, 1 ms over on the other (a slower runner). The zoom-1 frame:

| Run (still frame) | Zoom 1 at 4× = build + draw | Moving pass | Composer: cells, buried cells | Pixels differ |
|---|---|---|---|---|
| Pass 6's final runs (5.74, 4.96 ms) | 11.41, 11.60 | — | 5.1, 4.5 | 0 |
| 49302317785, ink boxes and grown cells (4.53 ms) | 8.65 = 4.04 + 4.52 | 2.9 | 3.5: 0.8, 1.1 | 0 |
| 49329706858, ink boxes (4.21 ms) | 7.67 = 3.38 + 4.13 | 2.5 | 2.9: 0.7, 0.8 | 0 |
| 49329879167, ink boxes, master merged (4.85 ms) | 8.99 = 4.60 + 4.40 | 3.5 | 3.2: 0.7, 0.9 | 0 |

Every pair in every run drew 0 pixels unlike the reference backend.

## What changed (kept)

**The cells marked by the pictures' ink.** Each frame the composer draws again only the 8 px cells that the changed moving pictures reach, and every picture that reaches those cells. It took a picture's reach from its frame's whole box. A creature's frame is sized for its every pose and is mostly clear, so a creature marked cells round it that it never draws in, and pulled its neighbours' pictures into them. The composer now takes the box of the pixels a picture can draw (`draw-list.ts`'s `inkBoundsInto`): the packed cuts of its frame, accent and glow within its clip, and for a silhouette, the creature's cuts within its mask's. The cells drawn again fell from 489 ops in 140 boxes (pass 6's profile) to about 340 in 85.

Measured both ways round (half the difference of the two pairs' "b less a", frame / draw, ms):

| Run | Reference fortress | Played fixture | Same both sides (reference) |
|---|---|---|---|
| 49302317785 | −2.64 / −2.74 | −0.07 / −0.10 | +0.05 |
| 49329706858 | −0.74 / −0.92 | −0.13 / −0.12 | −0.07 |
| 49329879167 | −0.98 / −1.13 | −0.15 / −0.16 | +0.21 |

`look-switch.ts`'s `inkSwitch` turns it off for the measurement; the game never sets it.

## Tried and not kept

**The cells grown to hold their pictures whole, drawn with no clip.** Pass 6 found that setting a clip of many boxes is costly in the software canvas. This pass grew the marked cells until every picture drawn again over them (a backend run as one) lay within them whole, so the pass needed no clip. It was capped at twice the marked cells, because moving water touches itself and grew the cells along the whole river. It drew the same pixels, but more pictures again (452 ops in 102 boxes against 336 in 86). Both ways round in run 49302317785: +0.44 ms alone (draw +0.45), and with the ink boxes −0.71 against −2.64 for the ink boxes alone. The played fixture: +0.15.

## What is left

- **The moving pass, 2.5–3.5 ms**: `movingTiles` (the creatures layer most), the silhouettes, the sorting. It is spread thin.
- **The composer, 2.9–3.2 ms**: the cells 0.7 and the buried cells 0.8–0.9 (the river's light below the view, once in 7–8 frames), and the frame's blit and read about 1.4. The cells still draw each part of a creature as its own image: its run, its shadow (semi-transparent, so never part of the run), its silhouettes and the standing pictures drawn again over it.
- **Layers built at 4× and building ahead**, 0.5–1.0 ms a frame.
- The runners vary: the case is within budget on the faster runner and 1 ms over on one at 4.85 ms. T-1115 stays open. Its work file lists what is left.
