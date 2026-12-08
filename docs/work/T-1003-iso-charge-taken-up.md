# T-1003 — A charge taken up redraws its face on the graphical map

**Source:** [T-939's work file](../archive/tasks/T-939-iso-buildings.md) · **Size:** S · **Needs:** T-939 · **Status:** open

## Why

The buildings layer draws a packed charge in the static pass and marks its chunk on `ChargePacked`, `ChargeDrowned` and `ChargeMisfired`. `UndoDesignation` on a charge's face before its fuse is lit takes the charge up (03 § Blasting) with no event naming the face, so the cached layer keeps drawing the charge until something else marks that chunk.

## What to do

- Either 03 emits an event when a charge is taken up (`ChargeTakenUp { tile }`, listed in 03 § Interfaces and 23 § Events consumed), and `layers/buildings.ts` adds it to its charge events; or the layer marks the tiles of every `UndoDesignation` command's result. The first is the plain one.
- A unit test: a charge laid then taken up bumps its chunk's version.

## Files

Owns: the event in `src/systems/terrain/` and its spec lines (a presentation event, so no sweep), the one name in `src/render/iso/layers/buildings.ts`.

## Gates

lint, typecheck, interface:check, docs:check; the terrain unit tests and the T-939 unit test.
