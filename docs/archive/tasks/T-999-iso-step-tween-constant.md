# T-999 — `ISO_STEP_TWEEN_MS` into `render/constants.ts`

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-942's work file](T-942-iso-creatures.md) · **Size:** S · **Needs:** T-942 · **Status:** open

## Why

23's tuning table has `ISO_STEP_TWEEN_MS` (150), the time a creature's picture slides from its last tile to its tile. Every constant of 23 lives in `src/render/constants.ts`, but T-935 did not add it there and T-942 owned only its layer file, so T-942 defines it in `src/render/iso/layers/creatures.ts` (exported, with a comment naming its home).

## What to do

- Add `ISO_STEP_TWEEN_MS = 150` to `src/render/constants.ts` in a `// Graphical mode: creatures` block after the renderer's, with its one-line comment.
- Import it in `layers/creatures.ts` and in `test/unit/render/iso/t942-creatures.test.ts`, and drop the layer's own definition.

## Files

Owns: `src/render/constants.ts` (the one line), `src/render/iso/layers/creatures.ts` (the import), the T-942 unit test's import.

## Gates

lint, typecheck, docs:check; the T-942 unit test; nothing else moves.

## Decisions (as done)

- `ISO_STEP_TWEEN_MS = 150` is in `src/render/constants.ts` under `// Graphical mode: creatures`; `layers/creatures.ts` and `t942-creatures.test.ts` import it. 23's table already had its row.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
