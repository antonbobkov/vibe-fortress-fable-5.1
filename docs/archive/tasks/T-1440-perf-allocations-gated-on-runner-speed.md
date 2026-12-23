# T-1440 — The per-system allocations pass or fail with the runner's speed, and the 80-dwarf fixture is gated only at 2x

**Closed:** 2026-12-22, in t-perf-1222.

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** S · **Needs:** a decision (normalise how) · **Status:** open

## Why

T-1395's system 10 was over its allocation from T-1357 (2026-12-18) until a timing run happened to be made (2026-12-22). Two things let it through, and both are still there:

1. **Only the played fortress is held to the allocations.** `perf_reference.test.ts` asserts `ALLOCATION_MS` on the 20-dwarf played fortress. The 80-dwarf furniture fixture, on which `performance-budget.md` says every budget was measured, is held only at twice each budget (`per-system.test.ts`). On it, today's master measures system 10 at 0.63–0.64 ms (27 % over), 18 at 0.22 ms (11 % over) and core at 0.29–0.34 ms (run 51096128346). None of these fails a check.
2. **The same code moves by 1.4–1.9x with the runner.** Over the 18 timing runs since 2026-11-05, the furniture fixture's average tick on close to the same code ranged from 2.4 ms (2026-11-17) to 4.6 ms (2026-12-10). T-1395's own run (51067343947, 0.264 ms for 10 on the played fortress, 0.497 on the furniture fixture) came on a fast runner. Today's master on a typical runner (51096128346) measures 0.383 and 0.632–0.643 ms. A system near its allocation passes or fails by which runner it gets. The graphics budget already solved this by normalising to a same-run reference frame (`performance-budget.md`, "judged on the normalised frame").

## What to do

Decide, then do one of:

- **A. Normalise the system figures to the run.** Divide each system's ms by a reference workload timed in the same process, such as a fixed synthetic loop or a frozen copy of a system's work. Hold the normalised figure to the allocation on both fixtures. This mirrors the graphics suite's "4.0 ms still frame".
- **B. Hold the furniture fixture to the allocations too, at a tolerance that fits the runner spread** (for example 1.25x rather than 2x), and print every system's share of its allocation in the step summary. Then a system near its allocation is seen on every run, not only on a slow one.
- **C. Keep the gates, and run suite=timing on a schedule** (weekly), so a growth is seen within days. That alone would have found T-1357's 10.

The audit suggests A with C. T-1357 itself was caught by no gate only because no timing run was made: it took the played fortress's 10 to 0.70–0.84 ms, over on any runner, so C alone would have found it. A is what finds the slower growths: the furniture fixture's 10, 18 and core today.

## Evidence

- Raw history: every `measure.yml` suite=timing run since 2026-11-05 (run ids, commit, furniture and played figures per system) is tabled in the audit report.
- Nearly the same code on two runners: master 0857754a4 (51096128346) and T-1395's WIP head c684058d8 (51067343947; master adds T-1395's last commit and T-1389/T-1394): furniture average tick 3.64–3.72 vs 2.65–2.67 ms; 10 0.632–0.643 vs 0.497–0.499; 04 0.79 vs 0.545.

## Spec

- `docs/01-architecture/performance-budget.md` § Per-system tick budget, § Measurement; `docs/process/testing-strategy.md` (the performance tier).

## Tests

- The verdict test of whatever normalisation is chosen, given two runs' JSON, as `graphics_budget_verdict.test.ts` does for frames.

## Decision

A, with B's tolerance and step summary, done in t-perf-1222 (2026-12-22); C not done (a scheduled run is the orchestrator's call on the Actions budget).

- `measure-reference.ts` times the runner probe (`runner-probe.ts`, T-1202) before and after the ticks and takes the lesser. `test/perf/system-budget.ts` scales each figure by `SIM_PROBE_REFERENCE_MS / probe`. The reference is 55 ms, the EPYC 9V45's probe (51–61 ms in run 51196313269); a 7763 reads 82–104 ms. Across the two A/B runs, a fixture's ticks over the probe agreed within about 11% (furniture: 2.0 ms at 53 ms, 3.1 ms at 95 ms).
- `per-system.test.ts` holds the furniture fixture to the allocation × 1.25 normalised (was raw × 2), and `perf_reference.test.ts` holds the played fortress to the allocations normalised. Both print each system's share. The furniture table also goes to the step summary. Timing run 51200935646 (7763) passed. The highest shares were 18 at 79% and 10 at 78%.
- `test/unit/t1440-system-budget.test.ts`: the same code on runners 1.4x apart gets one verdict, where the raw figures would get two.
