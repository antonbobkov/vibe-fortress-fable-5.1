# T-1464 — The batch of 2026-12-22: its deaths rise, the better-armoured raids at perils 2 and 4

**Closed:** 2026-12-22, in a788700ba.

**Source:** the paired sweep of master's batch `25ef4c79c` (run 51190283923) against `0857754a` (run 51094114535), t-batch-1222-check · **Severity:** decide · **Size:** S · **Needs:** — · **Status:** decided (2026-12-22); its two follow-ups are [T-1465](T-1465-kin-call.md) and [T-1466](../../work/T-1466-gallery-wall-breach.md)

## Why

The batch (T-1402..T-1414 mood numbers, T-1444..T-1462 UI, T-1441/T-1442 food and cloth, T-1456 cavern lakes, T-1399..T-1401/T-1451 hostile kits, T-1433 and T-1435 perf) was swept as a whole. Run 51190283923 is also the base for the week's branches.

| Group | Timelines moved | Deaths up / down / equal | Deaths | Paired deaths | Living | Paired living |
|---|---|---|---|---|---|---|
| peril 0 (pooled) | 28 of 28 | 3 / 2 / 23 | 0.5 → 1 | +0.5 (± 0.71) | 490.25 → 492.25 | +2 (± 2.13) |
| peril 2 (pooled) | 28 of 28 | 15 / 8 / 5 | 29 → 41 | +12 (± 7.46, floor) | 450.75 → 390.75 | -60 (± 28.48) |
| peril 4 (pooled) | 24 of 24 | 12 / 12 / 0 | 66.25 → 73 | +6.75 (± 12.84, floor) | 313.25 → 319.5 | +6.25 (± 29.29) |
| **Pooled** | 80 of 80 | 30 / 22 / 28 | 95.75 → 115 | **+19.25** (± 13.15) | 1254.25 → 1202.5 | **-51.75** (± 41.56) |

**Paired verdict: pass** (deaths 1.46 noises, living 1.25, rise count 1.11). Deaths by cause, summed over the four shifts: killed 144 → 192 (peril 2: 30 → 67), bled out 235 → 253, infection 2 → 11 (9 of them at peril 2, `three-years-p2-5` at every shift); **no death from hunger or thirst on either side**, so T-1441's wagon larder and T-1442's released cloth starve and bleed no one (bled out +4.5 a shift is the bloodier fights).

Two fortresses died out (none in the base):

- `three-years-p4-4` at shift 100 (11 → 48 deaths, extinct day 189): the year's siege (33, day 184; the base's same siege on the same day) rammed the gate (slate, day 185) and broke a built wall at (30, 15, 33) on day 187, beside the stair of the marksdwarves' gallery (31, 16), which the script had dug and closed on days 181–182. On days 188–189, 46 died on the hall level (z 27) behind the second line, whose four doors stood locked from day 184 and were never broken: the squad of eight first, then 38 civilians fleeing. The script's own log puts the deaths to an ambush party (117442238) "sprung below", with the gallery "done". Traced in run 51204158619 (`test/perf/t1399_trace_probe.test.ts`, `TRACE_RUNS=three-years-p4-4@100:175-190`); the killers were tier-4 Gloam warriors (spear 11, axe 6, warhammer 6), archers (15) and a captain (4). In the base the siege's picklock opened the gate on day 185 and only 11 died in the whole run. The same seed died the same way at shift 0 in T-1399's own sweep. How the party came behind the second line (the gallery stair, its hatch, the stealthed ambush) is not yet traced: [T-1466](../../work/T-1466-gallery-wall-breach.md).
- `three-years-p2-5` at shift 0 (11 → 14 deaths, extinct day 235): an ambush on day 58 killed 6 of 11 (the base's killed 1). Hall spirit fell to 46 by the end of Year 1 (base 66), under `IMMIGRATION_SPIRIT_MIN` (55), so after Year 1's two guaranteed waves no wave came (2 waves, 7 immigrants; the base had 11 waves, 81), and the hall dwindled to none.

## Decision

2026-12-22, t-batch-1222-check (the owner is away and asked for my judgment):

- **The batch is adopted.** Its paired verdict passes; the rise is the raids T-1399 made as the spec writes them (every warrior armed, tier-1+ archers in jerkins, half of tier-3 warriors in mail), not a rule that kills by itself. The peril-2 "killed" doubling is the same armour at tiers 1 and 2.
- **No counterweight on the raids themselves** (gate and ram numbers, raid sizes, the first-death pause): the first-death pause is the UI's and moves no sweep figure; the ram took the gate in a day and the wall in two and a half, as 14 says, each with its danger line; and a tier-4 party let into the halls of a fortress whose squad trains unarmed (its log: six soldiers "unarmed" on day 182) is meant to be deadly at peril 4. What is left to find is how the party came behind a second line that held, which is the script's defence (the instrument) unless the trace finds a rule letting it through: [T-1466](../../work/T-1466-gallery-wall-breach.md), left open.
- **The peril-2 extinction is a death spiral, and gets a floor:** grief after a lost fight held the hall spirit under the immigration bar, so the help that would have ended the spiral never came. [T-1465](T-1465-kin-call.md): a hall below a founding party (7) calls its kin whatever its spirit. Built and swept in this branch.
- **Infection at peril 2** (2 → 11 over four shifts) is noted, not acted on: too few to trace apart from the fights that made the wounds; watch it on the next batch's sweep.

## Progress

2026-12-22: swept (run 51190283923), traced p4-4@100 (run 51204158619), decided as above; the kin call is in this branch; its paired sweep against 51190283923 (run 51207146260) passes, moving only `three-years-p2-5` at shift 0 (extinct → 50 living). The remaining batch movement (deaths +19.25, 1.46 noises; nearly all the armed raids at perils 2 and 4, and p4-4@100's breach) is explained above and accepted.
