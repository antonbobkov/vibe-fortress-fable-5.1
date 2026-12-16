# T-1229 — Four Benches, step 6: a measured three-year run with studies, and tuning the numbers

**Source:** [T-1225-four-benches-core](../archive/tasks/T-1225-four-benches-core.md); the Four Benches design, step 6 · **Size:** M · **Status:** open

## Why

The study numbers are the design's first guesses:

- `STUDY_POINTS_BASE` 10 and `STUDY_POINTS_PER_LEVEL` 2
- `STUDY_TRIAL_TICKS` 300 and `STUDY_TRIAL_XP` 8
- sizes 30, 60, 100 and 150
- `CRAFT_KNOWN_LEVEL` 5

Nobody has yet measured how long a fortress takes to unlock its workshops and recipes, or what the trials cost in stone, wood, meat and dwarf-hours.

## What to do

On GitHub Actions, run the three-year fortress with studies on (after step 4), on two or three seeds and presets. Record:

- the day each workshop and each recipe study is done
- how many come by study and how many are brought
- the dwarf-hours and items spent on trials
- which studies are never done

Compare the result with the design's intended pace (the first season's workshops within weeks, the last within the second year). Tune the constants and sizes in `12` § Tuning and `workshops-and-recipes.md` § Studies to match.

## Tests

The measured runs, recorded in a report under `reports/`. Any tuning change keeps `test/unit/workshops/studies.test.ts` in step with the spec's tuning table.

## Progress

- `test/perf/study_watch.ts` records each sweep seed's studies (the day each workshop became known and how, recipe studies ordered and done, trials and what they used up) and its beds (first bed, beds for every adult, floor nights by season of year 1) in its result file; the sweep job passes `perf_env`, so `-f perf_env="DEEPHOLM_STUDIES=0"` plays the matched baseline knowing everything.
- Baseline, studies off: sweep 49590420403 (at 41659bff, 80 seed-shifts, verdict pass).
- Script fixes found by the sweeps and `test/perf/t1229_study_trace.test.ts` (each with a test in `test/unit/t1229-*.test.ts`): the script never ordered a workshop study (its site checks read `not_known` as a bad site); a global study order starved behind the carpenter's orders; studies waited for a labor no adult had; a study order went with a workshop the script moved; the squad's kit orders, given again once their studies were done, went to the forge the script had moved. Game fixes: a save with a study order standing crashed (`id-fields.ts`); a bed's fiber waited on the farmer's workshop's study (flax and sporecloth now at the kitchen).
- Studies-on sweep with every fix: 49629268358 (paired with the baseline); three_years_main 49629281554.
