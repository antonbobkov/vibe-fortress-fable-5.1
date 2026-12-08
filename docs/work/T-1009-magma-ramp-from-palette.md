# T-1009 — Magma's art takes its colours from the palette's magma ramp

**Source:** [T-938's work file](../archive/tasks/T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938, T-979 · **Status:** open

## Why

T-938 draws magma in its own colours (`tint: 'none'`), as T-979 asks of light, so `src/render/sprites/art/fluids.ts` holds the melt colours of the four bands as hex numbers that mirror the palette's `magma_1` … `magma_7`. A colour then has two definitions, and the colorblind palette cannot change magma in graphics mode as it does in glyph mode.

## What to do

- Once T-979's untinted glow layer exists, draw the magma surface and sides as a grey melt tinted by the band's ramp colour (`fluid:magma`, `fluid:magma-top` as `tint: 'material'`, the layer passing `magma_1` … `magma_7` as water passes its ramp), with the crust in the tinted frame and the bright seams and bubbles in the glow frame, in their own colours.

## Files

`src/render/sprites/art/fluids.ts`, `src/render/iso/layers/fluids.ts`.

## Tests

Unit: magma at each band is drawn tinted by its ramp colour; its seams keep their colour; golden `iso/fluids-brook` moves only in the magma pool.
