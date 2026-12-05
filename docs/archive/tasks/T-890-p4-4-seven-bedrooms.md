# T-890 — `three-years-p4-4` at shift 50 ends with four bedrooms

**Closed:** 2026-12-04, in 7a6e7c25.

**Source:** [T-888's work file](T-888-gloam-warrior-outlives-party.md), its paired sweep · **Size:** S · **Needs:** — · **Status:** open

## Why

The sweep's seed job `sweep (p4-4, 50)` fails its T-156 witnesses on master: `expected [ 'seven bedrooms (4)' ] to deeply equal []` (runs 47367595047 at master 3e346e0e and 47369698894 at T-888's change; the job's log). The three-year script's fortress on that timeline is alive at the end of Year 3 with four bedrooms, where T-156 asks for at least seven. The same seed-shift passed at 2dd75f5b with T-887 (run 47316012703) and at 9eb165b9 with T-884 (run 47349549796), so one of T-883, T-879 or T-886 moved it, or the timeline only shifted onto a script gap it had all along.

## What to do

- Re-run `sweep (p4-4, 50)` on master (now with T-884 and T-887 too) and see whether it still fails.
- If it does, find why the script stops at four bedrooms on that timeline (dug and not furnished, no beds, rooms lost to a cave-in, fire or breach, or the script never ordering them) and fix the script or the rule, as a player would answer it.
- Keep the witness: seven bedrooms is what the script exists to exercise.

## Cause

A script gap, not a rule: **the fortress ran out of wood and the script had no other bed.** A probe on master `cd8f990c` (run 47415564750: `test/perf/t890_bedrooms_probe.test.ts` with `T890_PROBE=1`, p4-4 at shift 50; it ends on the world hash `533df1d2` of master's own sweep job, run 47415997790, so it is that timeline tick for tick) shows:

- The timber plan (the script's chop list, fixed at the opening: 171 trees of a box south of the wagon) lost most of its trees to fire, not the axe: 138 standing on day 21 (a fire on day 20 burnt a dwarf and two dogs), 113 on day 45, 59 on day 53 and 19 on day 69 with almost nothing felled between (the map's trees fell from 366 to 103 by day 69). The axe took the rest; the last tree stood (its chop unreachable) until day 153.
- Logs ran under 5 from day 61 and stayed at 0 from day 117 to the end. The carpenter's bed order (`make_bed_straw`, 1 log + 3 straw) waited `missing_input` from day 117 on; the fortress made 2 beds in three years and owned 5 (4 bedrooms and the hospital) while it grew to 37.
- The script kept digging and zoning its bedroom plans (all 20 dug, 18 zoned and set up by day 221), each with a wooden bed placed and waiting. A bedroom meets its requirement only with a built bed (14 § Rooms), so the fortress ended Year 3 with 4 bedrooms, 26 dwarves alive and 14 bedrooms each waiting for a bed. Straw was in stock all along (20 to 48).
- The script never falls back on stone: 14 § Beds has the stone bed for exactly this (the mason's, 1 raw stone + 3 straw, rests at 95), and the script knew only the wooden one.

Which of T-883, T-879 or T-886 moved the timeline onto the fires does not matter: the gap was there on any timeline whose woods burn.

## Decisions

- **Once the wood is gone the beds are of stone** (script, `three_years_fortress.ts`: `woodGone`, `bedType`, `keepStoneBeds`). The wood is gone when no log is in stock and fewer than `STONE_BEDS_TIMBER` (4, half the script's chop batch) trees of the timber plan stand. It is kept once reached (the `stone beds` phase): the plan's trees do not come back within a run (a sapling takes years, 07), and a log a caravan brings is better spent on barrels than on a bed nobody's site wants.
- Then each wooden bed still waiting for its bed (state `planned`: none brought) in a bedroom, the hospital or a dormitory is cancelled and a stone bed placed in its stead at its priority; new bedrooms and dormitory beds get stone beds; the mason makes them of straw (`make_stone_bed_straw`), first among his orders, as many as the planned stone beds want less those loose and on order. Straw only: the cloth stays the hospital's, as for the carpenter's beds (T-571). A wooden bed already brought to its site is left to be built.
- The carpenter's bed order is dropped once the wood is gone (`three_years_economy.ts`, never while he is at a bed), so a later log goes to the barrels. This touches the carpenter's order block, not the script's food code.
- Spec: no rule changed (14 § Beds already has the stone bed). The script's behaviour is written in [testing-strategy.md](../../process/testing-strategy.md) § The long scenarios.
- The fire that burns the woods stays: it is 05's ordinary fire, and a fortress sleeping on stone beds in a burnt valley is a story. Not new, so not added to `fun-features.md`.
- Follow-up: the script fells no tree outside its timber plan (some 80 still stood elsewhere on day 117), so the barrels and the charcoal still wait on a log in such a timeline: `docs/work/T-894-timber-beyond-the-plan.md`.

Unit test `test/unit/t890-stone-beds.test.ts`: a bedroom's planned wooden bed with no log and no timber becomes a stone bed with the mason's order (without the fix the script has no such step), and stays wooden while a log is in stock.

Probe of the fix (run 47419377829, same seed-shift, ending on the change's sweep hash `efbe8d0d`): the phase on day 117, 11 stone beds ordered, 13 built by day 153; 17 bedrooms met on day 153 and 18 at the end, against 4.

## Measurements

It still failed on master: `sweep (p4-4, 50)` of the base sweep (run 47415997790, master `cd8f990c`, branch `t890-base`) failed "seven bedrooms (4)".

All at 04623d76 (the code; later commits change only `docs/`), base `t890-base` = master `cd8f990c`:

| Gate | Run | Verdict |
|---|---|---|
| Base sweep | 47415997790 | pass (pooled); `sweep (p4-4, 50)` fails "seven bedrooms (4)", `sweep (p4-2, 0)` fails an invariant |
| Change sweep, paired with the base | 47421921807 | **pass**; `sweep (p4-4, 50)` passes its witnesses and invariants (adults never under 12 in its last 56 days; the fix probe's 18 bedrooms met at the end) |
| Defence seeds | 47421925463 | pass (mean 6.88 / 6.75 of 8) |
| Instrument | 47421929959 | pass, no bounds exceeded, none worsened together |
| CI | 47421936096 | green, e2e 47 passed |

Paired: 2 of 80 seed-shifts moved; deaths +5 (± 4.52, +1.11 noises), living −1.25 (± 2.14, −0.58 noises), deaths rose in 2 and fell in 0 (+1.41 noises): nothing at 1.5 noises. Pooled 170.25 → 175.25 deaths, 1063.75 → 1062.5 living; the change's sweep 20 / 7 / 0 / 1062.5 / 175.25, verdict pass. Movers: p4-4 at 50 (deaths 31 → 49, living 22 → 14) and p2-3 at 150 (5 → 7, 66 → 69). Under 1.5 noises no trace is owed, but the p4-4 rise was looked at: its timeline parts on day 117, and on day 285 an ambush sprang on the watch during the look after a raid's alert and went down into the halls, killing 24 (`docs/work/T-896-ambush-at-the-look.md`); on the base the same look found nothing. No death is the stone beds' own.

`sweep (p4-2, 0)` fails `container.no-work-tile (chest)` at t388800 on both sides with the same world hash: a master failure since T-888's sweep, not this change's (`docs/work/T-895-p4-2-chest-no-work-tile.md`).

Local: typecheck, lint, strings:check, content:check, interface:check, docs:check; vitest `test/unit/t890-stone-beds.test.ts`, `docs-links-check`, `world-hash-script`, `t176-seed-hashes`: pass.
