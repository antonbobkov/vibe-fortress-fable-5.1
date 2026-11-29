# T-802 — Peril grows with renown

**Closed:** 2026-11-28, in 968ecc86, 07d310d8, a6d3be5c, 1acd3a5c.

**Source:** T-793-late-game-idle (playtest 7, [report](../../../reports/data/2026-11-26-playtest-7.md), finding 6), its option 3 · **Size:** M (a balance change and a sweep) · **Needs:** — (owner decided 2026-11-28) · **Status:** open

## Why

Peril 2 sends the same Gloam raid of 16 a year from Year 2 to Year 6. The playtest's fortress was "fair and safe, but dull" from Year 4: one raid a year, always a horde, looted while the fortress sat locked in, and never a siege. T-793 took the two parts of its finding that need no balance call (the hearth hall relieves purpose; a hint at the population cap names the sinks). This third one changes the threat schedules, so it is the owner's choice.

## Owner's decision (2026-11-28)

Adopted: "Lower peril should just mean powerful raids come later than sooner." Peril sets how soon the stronger threats come, not whether: a settled, renowned fortress at peril 2 meets the next perils' kinds (sieges, bigger bands) later than one at peril 3 or 4 would, but it does meet them.

## What to do

- A renown above 60 (Year 4 in the playtest) adds the next peril's kinds (a siege) or its band sizes to the schedule (18 § Schedule).
- Measure on the three-year sweep at peril 2 extended to six years: deaths, living, raids turned back, and the defence check. T-793's six-year probe (`test/scenarios/t793-probe.test.ts` on the branch `t793-probe-base`; its work file says how it was run) is a starting point.

## Decisions (the agent, 2026-11-28)

The rule is 18 § Schedule peril; these are the choices behind it.

- **Step through thresholds, not a single switch and not a blend.** The schedule reads the rows of the *schedule peril*: the region's peril plus one per `RENOWN_PERIL_STEP` (60) of renown, at most 4. So renown 60 reads the next peril's rows (the proposal's rule) and renown 120 the one after. A blend of band sizes was rejected because it could not bring a new kind (a siege) and would give rows that no table states. In practice 120 is out of reach: playtest 7's fortress held about 74 at Year 7.
- **A step is kept (a ratchet).** The first version lost a step 10 below its threshold (`RENOWN_PERIL_FALL`). The six-year probe showed that this does not work. On `playtest-1126-p2` renown reached 60.0 on day 557 and fell to 40.9 by day 577. Most of a settled fortress's wealth is meals, and a raid takes loot, so renown swings by a third within days. The step was lost between days 569 and 577, around the day of the first siege's roll (575), and it came back only on day 652. The siege was finally warned on day 671, the last day of the probe. So a step that falls back with renown turns sieges off before they come, and the panel's preview flickers. Now a step, once reached, is kept: "the Gloam do not forget". A fortress that loses its wealth or its people still meets smaller parties, because sizes follow the renown of the day. `RENOWN_PERIL_FALL` is gone.
- **What a step changes.** Every kind's interval, `base`, `perRenown`, `max` and warning come from the new row. A kind already possible keeps its first date and its next roll. A kind that becomes possible is first possible from the later of its row's `earliest` and the day of the step, with its first roll drawn as at embark (1 to `min(intervalMin, 20)` days). The row's `earliest` still holds, so a peril-2 fortress that reached 60 in Year 2 would get no siege before peril 3's Spring of Year 3. (`applyScheduleStep` also handles a move down, keeping a stopped kind's next roll, for a later caller such as a breaker row. The threats system never moves down.)
- **Makeup by the schedule peril, gear by the region's.** Trollkin and hexers read the schedule peril (`HEXER_FIRST_YEAR` is the "first year by peril" row the siege-breaker proposal will copy, with a renown floor). The gear tier stays at the region's peril, so renown brings the Gloam sooner and in greater numbers, not better armed. The passes stay closed in winter at a region peril ≤ 2, now for sieges as well as raids. That changes nothing that existed before, since no siege came at peril ≤ 2.
- **Peril 0.** A `serene_vale` never steps: it keeps thieves only, at the peril-0 row, as its trait promises ("peril fixed at 0"). The sweep's peril-0 seeds are all `serene_vale`. A plain peril-0 region does step, to peril 1 (small raids, at most 12), following the owner's rule that a lower peril means later, not never. This also matches the siege-breaker proposal ("peril 0 … nothing in serene_vale").
- **The player can read it.** A rise is an alert, `PerilRose` ("Word of the fortress's riches has spread. The Gloam will come as they do at peril 3: more often, and more of them."). The Threats panel's line under the peril names the next threshold or the step taken. The schedule preview gains a Sieges row, which it never had: peril 3 and 4 sieges were never previewed.
- **Saves.** `renownStep` is saved only when it is above 0. A load reads that peril's rows, then the saved ticks. An older save loads at step 0 and steps on its next day, if its renown allows.

## Measurements

The full figures are in [the report](../../../reports/audits/2026-11-28-peril-grows-with-renown.md).

- **Three-year sweep, paired at `f1c62fc4`:** living 1065.5 → 1065.25, deaths 151.25 → 151.5. Runs 46139551323 (base) and 46191501816 (rule). Both are blocked against the reference by master's own drift (T-814).
- **Defence check:** identical, 6.88 of 8 turned back and 6.00 with a soldier's kill, pass. Runs 46139553553 and 46191504240.
- **Six years, Years 4 to 6:** deaths go from 13 to 113 over the three probes the rule changes. On `playtest-1126-p2` at peril 2, renown reaches 60 in Year 5 and the first siege (32, with 6 trollkin and 2 hexers) comes in Year 6. It wipes out the fortress: 80 deaths, 0 living. The same seed at peril 3 on master is also wiped, in Year 5. On `three-years-p2-3` at peril 2, a siege of 32 comes in Year 4, and deaths go from 3 to 9 (77 living, not 80). At peril 3 the fortress reads peril 4's rows from Year 4, and deaths go from 5 to 20 (73 living, not 78).

This is a large late-game cost on one seed. It is the owner's rule working as asked: the sieges come later at peril 2, but they come. The three-year script has no answer to a peril-3 siege on that seed at any peril. Whether the step should come later or bring less is the owner's decision. The script's answer is [T-835-siege-wipes-the-script](../../work/T-835-siege-wipes-the-script.md).

## Done

- [x] The owner's decision recorded here and in 18.
- [x] The rule in 18 § Schedule peril, its sweep and defence figures before and after, and the six-year probe (above).
