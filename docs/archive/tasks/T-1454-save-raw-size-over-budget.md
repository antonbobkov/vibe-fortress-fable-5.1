# T-1454 — The reference fortress's save is 11.6 MB uncompressed, over the 8 MB budget

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 7 · **Severity:** minor (the stored file is compressed to 442 KB and saving takes a third of its time budget; the budget line is what is off) · **Size:** S · **Needs:** — · **Status:** open

## Why

`performance-budget.md` § Memory budget gives "Save (uncompressed) 8 MB" for the reference scenario. `test/fixtures/reference-fortress.deepholm` (year 3, 80 dwarves, 27,428 entities) saves to 11,554,589 bytes before compression: 7.0 MB entities, 0.95 MB system state, 3.5 MB map grids. Compressed it is 442,075 bytes. The time budgets hold on this machine: serialize 262 ms and compress 83 ms against "Save: ≤ 1 s of simulation pause", load 873 ms against "load: ≤ 1.5 s". Nothing checks the size budget, so it went past without notice.

The entities section is JSON, about 257 bytes an entity, most of them items. It compresses about 30 to 1.

## Reproduction

`SAVE_AUDIT_SIZE_FILES=test/fixtures/reference-fortress.deepholm npx vitest run -c vitest.perf.config.ts test/perf/save_audit_probe.test.ts -t "size"` prints `[save-audit] size {…}` with `rawBytes`, `compressedBytes`, the times and the largest sections.

## What to do

Decide which of these, and record it in `performance-budget.md`:

- The budget is about the transient buffer a save builds, and 12 MB of it for a few hundred milliseconds is harmless next to the 300 MB steady state: raise the line to the measured figure with headroom (16 MB), name what it measures, and give the compressed size beside it.
- Or shrink the entities section (the item table's repeated keys and default fields, written column-wise as the map is), which also shortens serialize and load. That is a format change and needs its own old-save tests.

Either way, have `test/perf` check the size of the reference fixture's save against the budget, as the other budgets are checked.

## Spec

- `docs/01-architecture/performance-budget.md` § Memory budget, the Save line.

## Tests

- A perf check that saves `reference-fortress.deepholm` and holds `rawBytes` to the budget line (and the save and load times to theirs).

## Decision

Raise the line (the file's first way): "Save (uncompressed) 16 MB", named as the save's sections before compression, a transient buffer, with the compressed size beside it. Shrinking the entity table is a format change with its own old-save tests and buys nothing a player sees: the stored file is 442 KB and the times keep their budgets. `test/perf/save_budget.test.ts` (in `measure.yml`'s `timing` suite) saves the reference fixture three times and holds the raw bytes to 16 MB, serialize-and-compress to 1 s and load to 1.5 s (least of three). Locally under `nice` on the shared machine: 11,554,938 raw bytes, 442,134 compressed, 614 ms save, 1,242 ms load.

## Progress

Done on t-save-1222: performance-budget.md § Memory budget, save-format.md § Size estimate, the perf test and the timing suite's file list.
