# T-1285 — Iron bars read as lumps of coal

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 7) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

A bar (`bar` in `src/render/sprites/art/items-goods.ts`, about line 724) is one trapezoid ingot drawn in greys and tinted by its metal. Iron's palette colour is dark, so a stack of iron bars on a stockpile is a dark grey-black lump with no shine: at zoom 3 it reads as coal or a rock (`reports/audits/2026-12-16-playtest-21/iron-bars-as-coal.webp`, hover: "4 iron bar"). Beside it, the linen bandages read as grey pipes or hooks. Silverstair keeps 43 bars, so a metal stockpile is a field of coal.

Bars are the forge's goal; they should read as worked metal at a glance.

## What to do

Mock-ups of a bar stockpile (iron, copper, gold, steel) at zoom 2 and 3, then a pick:

- **A.** A bright metallic top edge and a specular glint on the ingot that the material tint does not darken (kept out of the tint as an accent, as 23 § Materials are tints allows).
- **B.** A, and a stack of two or three ingots for a stack of bars.
- **C.** Keep it.

Bandages could be a rolled bandage in the same pass, if picked.

## Spec

23 § The sprite atlas (the bar's accent), if A or B is picked.

## Tests

Goldens with bars, if a change is picked.
