# T-1003 — A charge taken up redraws its face on the graphical map

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-939's work file](T-939-iso-buildings.md) · **Size:** S · **Needs:** T-939 · **Status:** open

## Why

The buildings layer draws a packed charge in the static pass and marks its chunk on `ChargePacked`, `ChargeDrowned` and `ChargeMisfired`. `UndoDesignation` on a charge's face before its fuse is lit takes the charge up (03 § Blasting) with no event naming the face, so the cached layer keeps drawing the charge until something else marks that chunk.

## What to do

- Either 03 emits an event when a charge is taken up (`ChargeTakenUp { tile }`, listed in 03 § Interfaces and 23 § Events consumed), and `layers/buildings.ts` adds it to its charge events; or the layer marks the tiles of every `UndoDesignation` command's result. The first is the plain one.
- A unit test: a charge laid then taken up bumps its chunk's version.

## Files

Owns: the event in `src/systems/terrain/` and its spec lines (a presentation event, so no sweep), the one name in `src/render/iso/layers/buildings.ts`.

## Gates

lint, typecheck, interface:check, docs:check; the terrain unit tests and the T-939 unit test.

## Decisions (as done)

- **No new event: a poll.** `UndoDesignation` is applied in the command phase, which has no `emit`; a `ChargeTakenUp` would need 03 to keep the taken-up faces until its tick, a change of simulation state. Instead the buildings layer registers a `DirtyPoll` (the architecture's way for a picture that changes with no event): once a frame it asks 03's `charges()` and marks every face whose charge came or went, so a charge taken up (or gone any other way) redraws its face's chunk, and the chunk across an edge. Charges are few: the poll is a small map of them. The event rule on `ChargePacked`, `ChargeDrowned` and `ChargeMisfired` stays (it marks a frame sooner); nothing under `src/systems` changed. 23 › Performance lists the poll.
- **Tests.** `t939-buildings.test.ts` › T-1003: a charge laid, then taken up with no event, bumps its chunk's version on the next frame; nothing changed marks nothing.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed); interface:check unchanged (no event added).
