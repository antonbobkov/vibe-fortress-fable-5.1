# T-1028 — One-drawing buildings whose states are not symmetric turn with the camera

**Closed:** 2026-12-08, in 1c019d67.

**Source:** [T-976's work file](T-976-sprite-mirror-light.md) · **Size:** S · **Needs:** T-976 · **Status:** open

## Why

Since T-976 a one-drawing sprite whose faces are lit by side is shown as drawn in every facing, since flipping it would move the sun and a one-drawing thing is meant to be symmetric. A few one-drawing buildings have states that are not: a hatch's lid open to one side, a sprung trap's parts, a cage trap's door. Before T-976 their mirror at facings 1 and 2 moved the lid with the camera's turn (lit from the wrong side); now the lid stays on the same screen side at every turn.

## What to do

Look at the hatch, the pressure plate and the five traps (`src/render/sprites/art/furniture.ts`) at the four turns. Where a state shows a side, give the row two drawings (`facings: 2`, the back drawing its turned state), which T-976 then relights for the mirrors.

## Tests

The hatch's open lid moves between the screen's sides across the four facings; its lighter side face stays on the left.

## Outcome

Two drawings for the hatch (its lid), the weapon trap (its axle), the stone-fall trap (its frame) and the blast trap (its fuse); the pressure plate, the cage trap and the spike trap are symmetric and keep one.

Gates: lint, typecheck, docs, strings, interface; the render, graphical UI and golden tests locally; CI run 48231089144 green (npm test in four shards, e2e: 55 passed).
