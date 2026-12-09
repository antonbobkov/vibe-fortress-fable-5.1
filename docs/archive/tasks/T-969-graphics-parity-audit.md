# T-969 — Graphics mode: the parity audit and the default display

**Closed:** 2026-12-08, in 734654a0.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-967, T-958, T-959, T-960, T-961, T-962, T-963, T-964, T-965, T-966 · **Status:** open

Phase 5, the last task of the plan.

## Why

Before the graphical mode is offered as finished, every screen and every content row must be checked in it, and the owner must choose the default display (D-257).

## What to do

- Walk every screen, panel, tool and overlay of `ui-keymap-and-screens.md` in graphics mode against glyph mode, with screenshots: any fact, action or key missing, any picture unreadable.
- The art coverage of `sprites:sheet` over the four main tables: how many rows have art of their own, shared or glyph fallback.
- Write `reports/audits/<date>-graphics-parity.md` with the findings and the coverage; each finding that needs work becomes a work file; recommend the default display, for the owner's call (D-257).

## Files

Owns: the report and the new work files.

## Spec

None; the report is the input to the owner's decision.

## Tests

None (an audit).

## Gates

lint, typecheck, docs:check; the screenshots in the report looked at; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
