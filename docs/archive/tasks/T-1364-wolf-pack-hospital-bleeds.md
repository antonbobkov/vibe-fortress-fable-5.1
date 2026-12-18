# T-1364 — A wolf pack hangs about the gate for seven weeks and the bitten bleed out in the hospital

**Closed:** 2026-12-18, in dda68fd1d.

**Source:** T-1354 (trace of `three-years-p4-6` at shift 50 on t-late-fixes, sweep run 50209493571) · **Size:** S · **Needs:** trace · **Status:** open

## Why

From day 202 to about day 250 a wolf pack came to the gate nearly every day: the script raised and lowered the hearth alert some 45 times (`three_years_alert`, targets `wolf`). Ten dwarves died of it, all but one bled out, seven of them on the same tile, a hospital bed (36,23,26), days to a week after the bite. The fortress fell from 18 to 7.

It may be fair peril-4 drama, or the hospital may not be stopping the bleeding (no medic, no cloth after the thieves, or the patients not treated in time).

## What to do

- Trace the bitten dwarves from the bite to death: their wounds, whether a medic came, whether a bandage was at hand (17 § Treatment).
- Trace why the pack stayed seven weeks, and whether the squad ever met it.

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Treatment; `docs/02-systems/08-animals-and-domestication.md` (wild animals) and 18 for the pack's stay.

## Progress

- Before: traced `three-years-p4-6` at shift 50 on the T-1354 trace code (t-late-fixes 63912b855, hash `116f7276f2d8dc14` reproduced), run 50269462340 (`test/perf/wolf_trace.ts` on branch `t-wolves-trace`, not for master). One pack of four wolves came on day 204 and lived till days 229-238, killed one by one by the dwarves it bit; a second pack came on day 244. The pack hunted a dwarf at the gate every third day (08's hunger), as the spec says; the fortress sheltered (T-539) and had no armoured squad. Every bitten dwarf was taken to the hospital and every dwarf had Medicine on; the wagon's five linen ran out on day 212 (no bandage, no thread all along), and from then each serious bite bled out within a day, the `stop_bleeding` job blocked for a missing input. The caravan of day 194 had spent its goods on logs.
- **The pack stays as 08 says.** Wild animals leave only at `WILD_LIFETIME_DAYS` (42), over the cap or at the end of a flight; a pack is hungry every `PREDATOR_HUNGER_DAYS` (3) and any member's kill feeds them all, and a dwarf who bleeds out later is the biting wolf's kill. The wolves fled below 45% blood but the unarmoured dwarves rarely hurt them (5 to 6 a blow). No rule sends a beaten pack away, and none is missing: a pack that comes back every third day while the fortress hides is the peril it is meant to be (kept, docs/fun-features.md).
- **The bleed-outs are a hospital with no dressing.** Every bitten dwarf was carried in and every dwarf had Medicine on; the first three bites were bandaged in about 260 ticks at 43-81% blood and lived. A serious bite bleeds 3 a health tick and kills in about 700 ticks, so a treated dwarf has time; from day 212 there was no cloth, no bandage and so no `stop_bleeding`, and each death read only "has bled to death." The three-year script wished for bandages but bought logs first, and never cloth while logs were short.
- **Fix.** (1) The three-year script buys the dressings its hospitals keep (`hospitalDressings`) before other goods, cloth or bandages, as many as they lack (`three_years_economy.ts`, testing-strategy). (2) A dwarf who bleeds to death unbandaged says why: `CreatureDied.untreated` (`no_dressing`, `no_medic`, `no_way`) and its death line, also in Look's gone view; a `NoMedic` alert once a wound when no one else has Medicine; the Care line when no medic can reach (17 § Player-facing).
- Tests: `test/unit/health/t1364-untreated-bleeding.test.ts` (5; 4 fail without the health fix, the gone view without the Look fix), `test/unit/t1364-script-buys-dressings.test.ts` (fails without the script fix).
- After: master at the branch point (run 50281750692, hash `131e80e8473d4329`) and the branch (run 50285931254, hash `a59f0ab642dd56ea`) already take other timelines with no wolf bleed-outs and no `NoDressing`; on the T-1354 trace code with the script fix (run 50294014928, hash `77b959ae3d91a7f7`) the wagon's cloth is never spent below five, the hospital keeps 8 bandages and 12 cloth from day 155, no pack comes in days 195-260 and the fortress grows to 42.
- Paired sweep 50285968725 against base 50281584207 (master at 94aa3033f, default settings): **pass**, 79 of 80 timelines moved (the script's trades), deaths -8.75 (-0.69 noises), living +15.25 (+0.42 noises); peril 0 deaths 3 to 0. Every seed job of the change green. The base failed one seed job on a T-176 invariant (p2-4 at shift 100, a craft job holding a gone input), not this change's: `T-NEW-T-1366`.
- CI 50294477584 green (e2e 64 passed).
- Found and not done: `T-1367-played-fixture-stale-bandaging` (the played fixture's bandaging of a gone dwarf holds the wagon's cloth), the p2-4@100 craft job, filed already as [T-1366](../../work/T-1366-craft-job-holds-dead-item.md).

## Decision

2026-12-18, by the T-1364 agent: the pack keeps 08's rules (a hungry pack every third day, fed by any kill, gone at 42 days) and that is kept as peril; the bleed-outs were a hospital with no dressing, from the three-year script's purchases, and the game never said so. The script now buys its hospitals' dressings first, and a dwarf who bleeds to death unbandaged says why: no bandage or cloth, no one else with Medicine (`NoMedic` warns at the cut), or no medic able to reach.
