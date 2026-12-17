# T-1330 — The browser's cold atlas build keeps only a tenth of its budget on the slowest runner kind

**Closed:** 2026-12-17, in ed19f5293.

**Source:** T-1309 (its Measure runs) · **Size:** S · **Needs:** — · **Status:** open

## Why

After T-1309 the release build's cold atlas build took 1,162 and 1,192 ms (the middle of three fresh pages) on GitHub's AMD EPYC 7763 runners (Measure runs 50021384692, 50025328622), but 1,348 ms on an Intel Xeon Platinum 8370C (run 50025264156, runner probe 128.7 ms against 105 to 121 ms on the EPYC). The budget is 1,500 ms and the browser's check is not scaled by the runner's speed, as the Node build's is (T-1202). New art adds to the build (T-1287's magma took it from 10,113 to 10,587 frames), so on that kind the check may fail again in a few batches of art.

## What to do

Watch the release build's figure on the Xeon runners in the next Measure runs. Before it reaches about 1,450 ms there, either make the build cheaper again (T-1309's profile: the per-frame rasters and their garbage, `drawnBounds`, the creatures' `cast`), or scale the browser's budget by a runner probe timed in the page, as T-1202 does for Node, and record the choice in performance-budget.md § Rendering budget.

## Spec

docs/01-architecture/performance-budget.md § Rendering budget.

## Progress (branch t-perf-1217)

- Chosen: scale the browser's budget by the runner probe, timed in a page of the same Chromium. `atlas-build.spec.ts` times `probeWork` in a blank page after the three cold builds.
- The scaled budget is `atlasPageBudget(probe) = max(1500, 1500 × probe / ATLAS_PAGE_PROBE_REFERENCE_MS)`.
- The reference is 55 ms: the page's probe on an AMD EPYC 7763, where it read 53.9 and 59.4 ms (runs 50072592193 and 50079824221). Node's probe on the same runner read 119.7 ms, so the page has its own reference.
- No cheap win in the build itself was found. T-1309's profile spreads the cost over the per-frame rasters, `drawnBounds` and the creatures' `cast`.
- Test: `test/unit/t1330-atlas-page-budget.test.ts`. Spec: performance-budget.md § Rendering budget.
