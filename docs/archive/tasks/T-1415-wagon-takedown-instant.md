# T-1415 — The embark wagon comes apart in no time: its build time is 0 and `BUILD_BASE_TICKS` is never a default

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, trivial · **Size:** S · **Status:** open

## Why

14 § Tuning constants: `BUILD_BASE_TICKS` 100, "Default build time; types override". `jobs.md`: deconstruct takes `buildTicks / 2`. The wagon's row in `buildings-and-furniture.md` has "—" for its build time.

The constant is defined in `src/systems/buildings/constants.ts` and used nowhere. The content schema (`src/content/schema.ts`) requires `buildTicks` on every building row, so no row can fall back to it, and the wagon's exported row has `buildTicks: 0`. Its deconstruct job takes `floor(0 × … / 2)` = 0 ticks: the wagon is gone on the first working tick of the dwarf who reaches it. Every other building type sets its own time, so the wagon is the only one the default would change.

## What to do

Export a "—" build time as `BUILD_BASE_TICKS` (or make the schema field optional with that default), so the wagon takes 50 ticks to take down. Or, if no building is meant to use a default, delete the tuning row and the constant. Suggest the first.

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` § Tuning constants; `docs/03-content/buildings-and-furniture.md` (the wagon row).

## Tests

A unit test: deconstructing the wagon takes `BUILD_BASE_TICKS / 2` work ticks at skill 0.

## Decision

The file's pick: a "—" build time exports as no `buildTicks` (the schema field is optional), and `buildTicksOf` gives such a row `BUILD_BASE_TICKS`. The wagon builds in 100 and takes 50 work ticks to take down. 14's tuning row says which types use the default.
