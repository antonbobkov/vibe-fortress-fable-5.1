# T-1901 — Drawing the art at the start is over its budget again

**Source:** the graphics measurements of [the level change](../../reports/audits/2026-12-31-changing-level.md) · **Kind:** speed · **Severity:** low · **Size:** S to M · **Status:** open

The art is drawn once, when graphics mode first starts. Its budget is 1.5 s ([performance-budget.md](../01-architecture/performance-budget.md) § Performance), and it took 1.16 s when last measured. The browser check `atlas-build.spec.ts` (T-978, cold) now fails, on the base of the level change as well as with it: three runs of the base gave 1.72, 1.66 and 1.95 s, and two of three runs with the level change failed too (1.93 and 1.53 s). Two of the base runs were on the same kind of machine as the 1.16 s (AMD EPYC 7763).

Nobody saw it, because the whole `graphics` suite of `measure.yml` stopped at its first line from 2026-12-26 on: `src/render/sprites/measured.ts` imported its table in a way that only the game's own build understands. That import is mended with the level change.

**What to do:** find which art batch grew (`atlas-build-batches.json` in the run's files has each), then make it cheaper, or say why the budget should move.

**Check:** `gh workflow run measure.yml -f suite=graphics`; T-978 passes on two runs.
