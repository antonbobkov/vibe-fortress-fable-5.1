# T-1347 — Seed p2-5 at shift 100 stalls at seven dwarves and keeps no hearth hall

**Closed:** 2026-12-17, in e1631631d.

**Source:** T-1306's paired sweep (measure run 50138678984, sweep job p2-5 shift 100) · **Size:** S · **Needs:** trace · **Status:** open

## Why

In the twenty-seed sweep at 4442c9602, `three-years-p2-5` at shift 100 failed its T-156 witnesses with `[ 'a hearth hall' ]`: the fortress lived through three years with seven dwarves (9 at year 1, 9 at year 2, 7 at year 3), only two migrant waves, and no hearth hall room at the end. The sweep's verdict still passed (the paired verdict too: deaths +5, living -9.75, both under half a noise), but a sweep job failing is red on the run.

It is not T-1306's change: master at 58474213e, without it, fails the same way (run 50174720833; the branch, run 50174727302). The base sweep at a7544b6a5 (run 50103293787) grew the same seed and shift to 78 dwarves. So a change on master between a7544b6a5 and 58474213e moved this timeline into the stunted state. The trade fixes (T-1310 to T-1318) are the likely movers. Seed p2-5 is fragile: at shift 0 on a7544b6a5, and at shift 50 at 4442c9602, it stalled at six or seven dwarves too, but kept its hearth hall.

## What to do

- Trace p2-5 at shift 100 on master (`suite=perf`, `file=test/perf/three_years_seeds.test.ts`, `perf_filter=p2-5`, `perf_env=THREE_YEARS_SHIFT=100`): when and why the hearth hall stops being a room (its furniture taken, its walls dug, its zone removed by the script?), and why the migrants stop after the second wave.
- Fix the script or the rule that loses the room. If a seven-dwarf fortress may lawfully have no hearth hall, make the witness skip such a stunted fortress instead.

## Spec

- `docs/04-implementation/testing-strategy.md` (the three-year witnesses, T-156); `docs/02-systems/` rooms (the hearth hall).

## Trace

- **Bisect** (single seed job, `suite=perf`, `perf_filter=p2-5`, `THREE_YEARS_SHIFT=100`): 8ad64bfe1 passes (run 50183055750, 78 dwarves, the base's timeline), ecbb281b7 fails (run 50183060128), 6c261dc9e passes (run 50183064528, 66 dwarves). So the trade merge (T-1310..T-1318) moved this seed-shift onto the stunted timeline, as it moved all 80 (its own sweep: 80 of 80 moved); it changes no rule the stall turns on. Master since 6c261dc9e has moved it off again.
- **Why the stall** (`test/perf/t1347_hall_probe.test.ts` on 58474213e): wolves killed the founding cook (index 5) and the seventh founder (who keeps the general labors) on days 12 and 24. The founders keep their professions, so no founder holds `cooking` or `crafts`; only immigrants do. From day ~74 the gate watch (`keepGateWatch`, two `active` squads) posted the two immigrants who held them, and they claimed no job for the rest of the run. The mason's first order was a memorial slab (engraving, under `crafts`; `keepTheDead` puts it first), and its job stood open from day 66 to the end; the workshop holds one job (12 § Operation), so the standing `make_stone_block` order behind it never ran (one block made in three years). The hall's hearth stood planned for want of three blocks, the hearth hall never met its requirements, the hall spirit stayed under immigration's floor (21: every wave from day 84 refused for `spirit`), and the fortress stayed at nine dwarves. The kitchen's jobs stood open the same way (no meal cooked after day ~84).

## Decision

The script's own play, not a game problem: the rules did what they say (a workshop's unclaimed job yields only to an order ahead of it; a posted soldier takes no civilian job), and a player would give the labor to someone. The three-year script now does (`keepAHandAtEachBench` in `three_years_economy.ts`, testing-strategy.md): a workshop job that has stood open for `RAISE_AFTER_DAYS` calm daily looks because every holder of its labor stands at a post gets a hand, the unposted, unwounded dwarf with the fewest labors (bench specialists, the brewer, the broker and then the strong squad last). A training squad and a patient keep their labors (they come back to work): counting them as gone fired on day 18 for a smelting study on this seed and re-rolled the timeline. On 58474213e the rule fires on day 80 (crafts and cooking), the timeline is unchanged before it, and the hearth stands by day 112.

## Result

- On 58474213e with the rule (run 50191835374): `three-years-p2-5` at shift 100 ends Year 3 with 79 dwarves (10 waves) and passes its witnesses; the rule gave crafts and cooking on day 80 and cooking again on day 113.
- Paired sweep 50191838683 against master's 50181332462 (6c261dc9e, the same code as the branch point 4640a9993): pass. 21 of 80 timelines moved; deaths -3.5 (-0.49 noises), living +27.75 (+1.61 noises); rises 10 vs falls 11. `three-years-p2-5` at shift 0, which stalled at six or seven dwarves in earlier sweeps, went from 52 to 78 living.
