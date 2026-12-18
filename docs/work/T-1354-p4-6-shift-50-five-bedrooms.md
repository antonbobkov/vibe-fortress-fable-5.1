# T-1354 — Seed p4-6 at shift 50 skips a Year-2 wave and ends with five bedrooms, not seven

**Source:** T-1348..T-1353's paired sweep (measure run 50209493571, sweep job p4-6 shift 50; base run 50206294716) · **Size:** S · **Needs:** trace · **Status:** open

## Why

In the paired sweep of the late-game fixes, `three-years-p4-6` at shift 50 failed its T-156 witnesses with `[ 'seven bedrooms (5)' ]`. The fortress lived three years at peril 4: 13 dwarves at year 1, 13 at year 2, 22 at year 3, 16 deaths, 23 raids. The base sweep at 4a4face95 grew the same seed and shift to 13, 20 and 41, with the same 16 deaths. So this timeline lost a migrant wave in Year 2 and with it the dwarves the script builds bedrooms for. The paired verdict passed (deaths +8, living -0.5, both under a noise), but a sweep job failing is red on the run.

The branch's only change to the simulation is the Thane's draw (10 § The Thane's whim): a whim already met when drawn is not drawn. That moves every timeline with a Thane. A fortress that used to get a free met whim (312 superior items in stock) now has to meet one, so its hall spirit may be lower in some seasons, and a wave can be skipped while spirit is below Content. That may be what happened here, or it may be a plain chaotic move at peril 4.

## What to do

- Trace p4-6 at shift 50 on the branch and the base (`suite=perf`, `file=test/perf/three_years_seeds.test.ts`, `perf_filter=p4-6`, `perf_env=THREE_YEARS_SHIFT=50`): the Year-2 wave (skipped, and why), the whims drawn and met, and the hall spirit at each season change.
- If met whims carried this fortress's spirit, look at whether the whims the script can meet are too few. If the witness asks seven bedrooms of a fortress that lawfully stays small, make it scale with the population instead.

## Spec

- `docs/04-implementation/testing-strategy.md` (the three-year witnesses, T-156); `docs/02-systems/10-dwarves.md` § The Thane's whim; `docs/02-systems/21-immigration.md` (waves and spirit).
