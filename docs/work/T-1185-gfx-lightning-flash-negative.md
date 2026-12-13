# T-1185 — A lightning flash washes the ground and the goods white and leaves the furniture and trees dark

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 7 · **Size:** S · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

## Why

The weather layer's flash (`render/iso/layers/weather.ts`, 23 § Fluids, fire and weather): "on the stroke's frame the whole outdoor ground flashes white" (`ISO_FLASH_ALPHA` 0.45), drawn as a white diamond on each outdoor ground tile in the moving pass (`ctx.push({ kind: 'diamond', … alpha: ISO_FLASH_ALPHA })`). The goods on the ground come out washed with it, but the tables, chairs, beds, statues and tree crowns keep their storm-dark colours (they reach above their tile's diamond, and the renderer draws standing pictures again over the moving pictures behind them).

On the flash frame the reference fortress becomes a pale grey sheet with dark brown table tops, chair backs and tree crowns standing out of it: a negative of the fortress, not a lit one (`out/t-playtest-10-shots/d11-ref-storm-frames/030.png`; the frame before, `/020.png`, for comparison). It lasts one frame, but a storm strikes often, and the dark furniture is what the eye catches.

## What to do

Mock-ups first, then the owner picks:

- **A.** The flash is one wash over the whole outdoor picture, drawn after the moving pass (a single rectangle clipped to the outdoor tiles in view, or every outdoor picture lit by a flash step for that frame), so everything outdoors brightens together.
- **B.** The flash lights pictures rather than covering them: for its frame the outdoor light step goes negative (brighter than day), so the furniture, trees and creatures brighten with the ground, through the same lighting path night uses.
- **C.** Keep the ground wash and lower `ISO_FLASH_ALPHA` so the contrast with the unwashed pictures is small.

Reduced motion keeps no flash, as now.

## Spec

23 § Graphical mode › Fluids, fire and weather (the flash's sentence) and § Lighting (B).

## Tests

Unit (`test/unit/render/iso/`): on a flash frame a table on an outdoor tile is drawn brighter than on the frame before (A, B); with Reduced motion nothing changes. Graphics goldens with storms (`fluids-brook`) re-recorded and named.
