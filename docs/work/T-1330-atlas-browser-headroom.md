# T-1330 — The browser's cold atlas build keeps only a tenth of its budget on the slowest runner kind

**Source:** T-1309 (its Measure runs) · **Size:** S · **Needs:** — · **Status:** open

## Why

After T-1309 the release build's cold atlas build took 1,162 and 1,192 ms (the middle of three fresh pages) on GitHub's AMD EPYC 7763 runners (Measure runs 50021384692, 50025328622), but 1,348 ms on an Intel Xeon Platinum 8370C (run 50025264156, runner probe 128.7 ms against 105 to 121 ms on the EPYC). The budget is 1,500 ms and the browser's check is not scaled by the runner's speed, as the Node build's is (T-1202). New art adds to the build (T-1287's magma took it from 10,113 to 10,587 frames), so on that kind the check may fail again in a few batches of art.

## What to do

Watch the release build's figure on the Xeon runners in the next Measure runs. Before it reaches about 1,450 ms there, either make the build cheaper again (T-1309's profile: the per-frame rasters and their garbage, `drawnBounds`, the creatures' `cast`), or scale the browser's budget by a runner probe timed in the page, as T-1202 does for Node, and record the choice in performance-budget.md § Rendering budget.

## Spec

docs/01-architecture/performance-budget.md § Rendering budget.
