# T-1413 — A paved floor counts in room value, and paving an engraved floor lowers it

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** decide, minor · **Size:** S · **Status:** open

## Why

14 § Constructions, the `paved_floor` row: "On existing floor; clears grass and mud; blocks regrowth; no room value". `docs/04-implementation/algorithms/economy.md` scores every `Constructed` tile by its material, and so does the code: paving sets `TileFlag.Constructed` and the block's material, and `score()` in `src/systems/buildings/rooms.ts` takes the `Constructed` branch first (`constructedFloorValue(m)`: a stone's value, glass 6, a metal block its bar value / 5). Engraved and Smoothed flags are not cleared by paving, but the `Constructed` branch wins.

So a paved granite floor scores 2 a tile, more than natural stone (1); and paving over a smoothed (3) or engraved (3 + quality) floor lowers the room. A player paving a dining hall to stop mud loses its engravings' worth without being told. No test covers a paved tile's score.

## What to do

Decide which document is right: paving adds its material's value (14's row loses "no room value", and paving refuses, or warns on, a smoothed or engraved floor), or it adds nothing (`score()` skips `paved_floor` and keeps the floor's own smoothing and engraving). Suggest the second: paving is for mud and regrowth, not for value.

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` § Constructions, § Rooms and quality; `docs/04-implementation/algorithms/economy.md`.

## Tests

A unit test of a room's score with a natural, a smoothed, an engraved and a paved tile, and with the engraved tile paved over.

## Decision

The file's pick: paving adds nothing. `score()` skips a tile that holds a built `paved_floor` in the `Constructed` branch, so it scores as the floor it covers: its Smoothed and Engraved flags (which paving keeps) count as before, and a rough one counts as a rough floor of the paving's stone (1). 14's paved-floor row and § Rooms and quality's `tileScore`, and economy.md's `scoreRoom`, say so.
