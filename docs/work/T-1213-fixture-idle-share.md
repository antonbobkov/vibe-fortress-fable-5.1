# T-1213 — On the three-year fixture an hour saved from the walks goes to idling, not to work

**Source:** [T-1168](../archive/tasks/T-1168-walks-to-needs-pacing.md) (its measurements, Progress) · **Size:** S (a measurement first) · **Status:** open

## Why

T-1168 made a want-level hunger or thirst take the food and drink nearest by the walk. On the pacing probe (days 8–224) that cut the hours a dwarf-day on the way to needs from 5.98 to 5.18 on `pt9-a` and from 5.46 to 4.81 on `three-years-p0-3`, but the work share did not rise: it went from 35.2% to 33.3% and from 32.8% to 29.2%, while `other` (idle, duty, flight) rose from 21.3% to 25.3% and from 23.4% to 29.2%. So on the fixture work is short of jobs, not of hours: a dwarf back from a meal sooner finds nothing to do. The owner's play-test note was that dwarves are seen walking and resting more than working.

## What to do

Split the probe's `other` bucket into idle, duty and flight, and for idle record what the jobs board offered (no open job the dwarf may take, or all claimed). Then decide whether the three-year script under-orders work for its population (a script change, batched), or whether a rule keeps jobs from idle dwarves.

## Tests

The probe's split figures on `pt9-a` and `three-years-p0-3`.

## Decision (agent, 2026-12-14)

The three-year script under-orders work for its population; no game rule is at fault. A script change: `keepIdleHandsBusy` (test/scenarios/three_years_economy.ts) gives idle masons the fortress's rough stone, nearest the hearth, to smooth and then engrave at priority 7 (`BUSY_PER_IDLE` = 4 tiles waiting per idle dwarf, at a look with 2 or more idle). The rules that keep jobs from the idle (a workshop's job held for its assigned worker, 12 § Operation; a dig left to the pick holders, 11 § Assignment) work as specified: both follow from the script's own choices (dedicated workshop workers, `MINERS_PER_PICK` = 6 *unmeasured*).

## Progress

- The pacing probe (`test/perf/pacing_probe.test.ts`) splits `other` into idle, fight, flee, retreat, duty, patient, and samples each idle dwarf every 10 ticks for why (`idleWhy`), with the board's jobs by state, the blocked jobs' reasons, the open jobs passed over and, for `barred`, the eligibility check they failed (`barredWhy`); `months` gives work / idle / duty by 28 days.
- Before (master 6fad59c7's rules, days 8–224): `pt9-a` (run 49456910434) work 40.8%, other 17.3% = idle 17.3% (duty, flight, fight, patient 0); idle why: barred 60.3%, labor 19.1%, all claimed 10.3%, child 10.0%, a job open 0.3%. `three-years-p0-3` (run 49456917284) work 28.5%, other 30.1% = idle 30.1%; barred 77.6%, labor 10.8%, all claimed 6.5%, child 4.5%, blocked only 0.4%. Idle grows with the population: on p0-3 from 2–7% to 41% (56 dwarves, day 196).
- Diagnosis, `three-years-p0-3` days 84–140 (run 49458405841): barred 46.8%, all claimed 35.4%, labor 15.4%; the barred dwarves' reachable open jobs were digs left to the pick holders (2.4 a sample), the craftsdwarf's job held for its assigned worker (98% of barred samples) and fellings left to the axe holders.
- After: unit test `test/unit/t1213-idle-hands.test.ts` passes locally. Started on the branch head bd43abc4: probes pt9-a run 49459446101, three-years-p0-3 run 49459449440, `three_years_main` run 49459452856.

Next steps: read the three runs (`gh run download <id>`; probe JSON under perf/pace/), record the after split above; merge origin/master; static gates + `npx vitest run test/unit/render test/unit/ui test/golden test/unit/t1213-idle-hands.test.ts`; `gh workflow run ci.yml --ref t1213-idle`; final commit "T-1213: ..." with `sweep: batched`, Closes: T-1213 (a follow-up T-NEW for `MINERS_PER_PICK` if picks still bar idle miners).
