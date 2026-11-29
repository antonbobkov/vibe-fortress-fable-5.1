# T-802: peril grows with renown, measured

**Task:** T-802 · **Date:** 2026-11-28 · **Code:** master `f1c62fc4` (base); the rule at `a6d3be5c` on branch `t802-renown-peril` (an earlier form, with a 10-point fall margin, at `968ecc86`) · **Source:** [the T-802 work file](../../docs/archive/tasks/T-802-peril-grows-with-renown.md), [playtest 7](../data/2026-11-26-playtest-7.md) finding 6

## The rule measured

18 § Schedule peril: the schedule reads the rows of the region's peril plus one for each 60 renown (`RENOWN_PERIL_STEP`), at most peril 4. A step is kept once reached. `serene_vale` never steps. Trollkin and hexers follow the schedule peril, and gear follows the region's peril.

## How

- **The three-year sweep** (`gh workflow run measure.yml -f suite=sweep`): twenty seeds at shifts 0, 50, 100 and 150. The base ran on a temporary branch at `f1c62fc4`, the rule on `t802-renown-peril`.
- **The defence check** (`-f suite=defence_seeds`): eight seeds at cadences 20 to 55.
- **Six years** (`-f suite=scenario -f scenario=t802a` … `t802d`): a probe on throwaway branches, `t802-tmp-probe-base` (`f1c62fc4` plus the probe) and `t802-tmp-probe-rule` (the rule plus the probe). The probe (`test/scenarios/t802-probe.test.ts`, not merged) drives T-793's three-year script for 672 days. It counts per year the raids, sieges, ambushes, bandits and thieves that arrived (`RaidArrived`, `AmbushSprung`), dwarf deaths (`CreatureDied` of a fortress dwarf), the living at the year's end, renown, and the schedule peril. The seeds are `playtest-1126-p2` (playtest 7's) and `three-years-p2-3`, each at peril 2 and peril 3.

## The three-year sweep

| | Living at year 3 | Dwarf deaths | Extinct | Need deaths | Verdict |
|---|---|---|---|---|---|
| Base `f1c62fc4` (run 46139551323) | 1065.5 | 151.25 | 0.5 | 0.75 | blocked (deaths) |
| Rule `968ecc86` (run 46141264932) | 1065.25 | 151.5 | 0.5 | 0.75 | blocked (deaths) |
| Rule `a6d3be5c` (run 46191501816) | 1065.25 | 151.5 | 0.5 | 0.75 | blocked (deaths) |

Paired: living −0.25 and deaths +0.25. One timeline moved (`three-years-p2-2` at shift 0: 58 to 57 living, 5 to 6 deaths). Within three years renown passes 60 only at the very end, if at all. Both base and rule are blocked against the reference (98.25 deaths) by master's own drift, which T-814 is tracing. The rule adds nothing to it.

## The defence check

Base (run 46139553553), rule `968ecc86` (46141267101) and rule `a6d3be5c` (46191504240): identical. Raids turned back 6.88 of 8, a soldier killed 6.00 of 8, pass.

## Six years

Years 1 to 3 are the same, base and rule, in every probe. Years 4 to 6:

| Seed, peril | | Raids (sizes) | Sieges (sizes) | Ambushes | Dwarf deaths Y4, Y5, Y6 | Living at Y6 | Schedule peril at Y4, Y5, Y6 |
|---|---|---|---|---|---|---|---|
| `playtest-1126-p2`, 2 | base | 3 (16, 16, 16) | 0 | 4 | 3, 1, 1 | 80 | 2, 2, 2 |
| | rule | 4 (16; 16; 20, 14) | 1 (32, Y6) | 3 | 3, 1, **80** | **0** | 2, 3, 3 |
| `three-years-p2-3`, 2 | base | 3 (16, 16, 16) | 0 | 4 | 1, 1, 1 | 80 | 2, 2, 2 |
| | rule | 3 (16; 20; 20) | 1 (32, Y4) | 6 | 1, 0, 8 | 77 | 3, 3, 3 |
| `three-years-p2-3`, 3 | base | 3 (20, 20, 20) | 1 (32, Y5) | 4 | 1, 2, 2 | 78 | 3, 3, 3 |
| | rule | 5 (24, 24; 24, 24; 24) | 2 (40, Y5; 40, Y6) | 7 | 3, 10, 7 | 73 | 4, 4, 4 |
| `playtest-1126-p2`, 3 | base and rule | 4 (18; 17, 11; 11) | 1 (24, Y5) | 2 | 8, 43, 0 | 0 | 3, 3, 3 |

Runs: base 46151854444, 46151856793, 46151859527, 46151861554; rule 46191509432, 46191511618, 46191514175. For `playtest-1126-p2` at peril 3 the rule changes nothing: renown never reaches 60 there, so 46151859527 serves for both.

Over Years 4 to 6 of the three probes that changed, deaths go from 13 (base) to 113 (rule). Eighty of them are one fortress. On `playtest-1126-p2` at peril 2, renown reached 60 on day 557. The first siege came in Year 6: 32 strong, and on peril 3's row it also brings 6 trollkin (2 + renown / 15) and 2 hexers. In Year 6 the fortress fell from 80 to 0. The same seed at peril 3 on master is also wiped, in Year 5, by its own siege of 24 and the raids around it. So the three-year script's fortress does not survive a peril-3 siege on that seed at any peril. The rule brings that siege to peril 2 two years later than peril 3 does, which is the owner's rule, and the script has no answer to it. On `three-years-p2-3` the peril-2 fortress meets a siege of 32 in Year 4 and loses 1 to 8 dwarves a year. At peril 3 it reads peril 4's rows from Year 4 and loses 20 over three years instead of 5.

## The fall margin

The rule first lost a step 10 below its threshold (`968ecc86`). A traced run of `playtest-1126-p2` at peril 2 showed that this fails. Renown reached 60.0 on day 557, was 58.0 on day 569 and 40.9 on day 577, and stayed between 41 and 53 until it rose again on day 652. The first siege's roll was due on day 575, and the step was lost before it. Most of the fortress's wealth is meals (71% in playtest 7), and a raid takes loot, so renown swings by a third within days. The step is now kept once reached (`a6d3be5c`), which is what the six-year rows above measure.

## Verdict

The early game is unchanged: the sweep moved by 0.25 in each figure and the defence check by nothing. The late game is more dangerous by design, and by much more on one seed. A peril-2 fortress that grows rich meets peril 3's siege, and the three-year script's fortress can lose everything to it, as it does at peril 3 itself. Whether that cost is right, or whether the step should come later or bring less, is the owner's call. The script's answer to a siege is left for later work.
