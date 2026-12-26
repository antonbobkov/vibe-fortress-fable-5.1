# T-1595 — The 12-24 batch may have made a tick a fifth dearer

**Closed:** 2026-12-25, in a0e9eb960.

**Source:** [what the raid changes cost](../../../reports/audits/2026-12-24-raid-cost.md), section 4 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The same three-year fortress (three-years-p0-1, shift 0), both builds in turn on one GitHub machine, three times each (run 51696595190): f97987247 took 365, 372 and 382 s, 2afb6d451 took 461, 445 and 449 s. That is +21%. The new hall ended with 78 dwarves against 69, which may explain part of it. It is one seed; the sweep's own job times, from many machines, do not resolve a difference.

## What to do

Time a hall of the same size on both builds in one job, on three seeds or more, with the per-system times. If the difference stays, find the system (the new animals and rats are the first to look at).
