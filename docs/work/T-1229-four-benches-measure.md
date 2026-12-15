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

- `test/perf/study_watch.ts` records each sweep seed's studies (day each workshop became known and how, recipe studies ordered and done, trials and what they used up) in its result file; the sweep job passes `perf_env`, so `-f perf_env="DEEPHOLM_STUDIES=0"` plays the matched baseline knowing everything.
- Baseline, studies off: sweep 49576697173 (at 6ff08150).
- First studies-on sweep (49576675436, cancelled after 24 seed-shifts) found the three-year script never ordering a workshop study once T-1226 made the ghost of an unknown workshop say `not_known`: its site checks took that for a bad site. No seed had a wood furnace or a smelter in three years. Fixed in the script (3140d5fc, `test/unit/t1229-script-studies-workshops.test.ts`).
- Studies-on sweep with the fixed script: 49582859352 (paired with the baseline); three_years_main 49582877640.
- Next: `analyze.py`-style summary of the two sweeps (pacing table by workshop and recipe study, waits from order to done, never-done, trials' cost, deaths and population paired), tune where the pacing is off, re-sweep, report to `reports/data/`.
