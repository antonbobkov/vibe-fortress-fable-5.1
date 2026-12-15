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
