# T-1347 — Seed p2-5 at shift 100 stalls at seven dwarves and keeps no hearth hall

**Source:** T-1306's paired sweep (measure run 50138678984, sweep job p2-5 shift 100) · **Size:** S · **Needs:** trace · **Status:** open

## Why

In the twenty-seed sweep at 4442c9602, `three-years-p2-5` at shift 100 failed its T-156 witnesses with `[ 'a hearth hall' ]`: the fortress lived through three years with seven dwarves (9 at year 1, 9 at year 2, 7 at year 3), only two migrant waves, and no hearth hall room at the end. The sweep's verdict still passed (the paired verdict too: deaths +5, living -9.75, both under half a noise), but a sweep job failing is red on the run.

It is not T-1306's change: master at 58474213e, without it, fails the same way (run 50174720833; the branch, run 50174727302). The base sweep at a7544b6a5 (run 50103293787) grew the same seed and shift to 78 dwarves. So a change on master between a7544b6a5 and 58474213e moved this timeline into the stunted state. The trade fixes (T-1310 to T-1318) are the likely movers. Seed p2-5 is fragile: at shift 0 on a7544b6a5, and at shift 50 at 4442c9602, it stalled at six or seven dwarves too, but kept its hearth hall.

## What to do

- Trace p2-5 at shift 100 on master (`suite=perf`, `file=test/perf/three_years_seeds.test.ts`, `perf_filter=p2-5`, `perf_env=THREE_YEARS_SHIFT=100`): when and why the hearth hall stops being a room (its furniture taken, its walls dug, its zone removed by the script?), and why the migrants stop after the second wave.
- Fix the script or the rule that loses the room. If a seven-dwarf fortress may lawfully have no hearth hall, make the witness skip such a stunted fortress instead.

## Spec

- `docs/04-implementation/testing-strategy.md` (the three-year witnesses, T-156); `docs/02-systems/` rooms (the hearth hall).
