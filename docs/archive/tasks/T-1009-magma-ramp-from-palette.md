# T-1009 — Magma's art takes its colours from the palette's magma ramp

**Closed:** 2026-12-08, in a2183beb.

**Source:** [T-938's work file](T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938, T-979 · **Status:** open

## Why

T-938 draws magma in its own colours (`tint: 'none'`), as T-979 asks of light, so `src/render/sprites/art/fluids.ts` holds the melt colours of the four bands as hex numbers that mirror the palette's `magma_1` … `magma_7`. A colour then has two definitions, and the colorblind palette cannot change magma in graphics mode as it does in glyph mode.

## What to do

- Once T-979's untinted glow layer exists, draw the magma surface and sides as a grey melt tinted by the band's ramp colour (`fluid:magma`, `fluid:magma-top` as `tint: 'material'`, the layer passing `magma_1` … `magma_7` as water passes its ramp), with the crust in the tinted frame and the bright seams and bubbles in the glow frame, in their own colours.

## Files

`src/render/sprites/art/fluids.ts`, `src/render/iso/layers/fluids.ts`.

## Tests

Unit: magma at each band is drawn tinted by its ramp colour; its seams keep their colour; golden `iso/fluids-brook` moves only in the magma pool.

## Decisions

- `fluid:magma` and `fluid:magma-top` are `tint: 'material'`: the melt white (the band's ramp colour exactly), the crust `grey(100)` and its mixes; the seams, the side stripes and the bubbles in the glow layer in their own colours (`SEAM`, `SEAM_CORE`). The layer passes `magma_1`, `magma_2`, `magma_3`, `magma_7` by band as water passes its ramp, with no lighting step as before. `MAGMA_BANDS` and its hex numbers are gone, and the top's four `top0` … `top3` animations are one `top` (the band is the tint now): 48 frames fewer.
- The crust is now the ramp colour times 0.39 rather than its own dark red: a little browner, hardly visible in `iso/fluids-brook`.
- Tests: `t938-fluids.test.ts` (the magma sprites are material-tinted; the layer passes the ramp colour, anim `top`), `t977-sprite-colour.test.ts` (a melt pixel is the ramp colour at each band; seams and bubbles the same at every band). `iso/fluids-brook` moved in the magma pool, and with T-977 and T-997 in its beds and dwarves.
- Gates: lint, typecheck, content:check, strings:check, interface:check, docs:check; vitest test/unit/render, test/unit/ui/graphical, t936, test/golden/render (byte-identical), world hashes (unchanged), test/golden/iso; CI 48193447396 green (npm test 4 shards, e2e: 51 passed). Presentation only, no sweep.
