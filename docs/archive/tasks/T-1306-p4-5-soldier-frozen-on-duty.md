# T-1306 — On `three-years-p4-5` at shift 0 a soldier stands two days on duty with thirst 99

**Closed:** 2026-12-17.

**Source:** the paired sweep of the owner's barrels-by-default change (branch t-owner-1216, 2446a7f8; Measure run 49966676312, job `sweep (p4-5, 0)`) · **Size:** S (a trace first) · **Status:** open

## Why

The seed failed its T-176 invariants on 2446a7f8:

```
dwarf.frozen-2d (duty/On duty) from tick 288000: t288000: dwarf 117441084 Katla Hearthaxe 34,16,31|duty|On duty|0
target 72226 unchanged since t285314; needs {"hunger":38.5,"thirst":99.2,"rest":86.9,"social":10,"comfort":94,"purpose":100,"joy":90.75}
```

Master d4f8545c passed the same seed-shift (run 49960080800). The change moved every timeline, and this one reached a state the others did not. Like T-1151, T-1176, T-1205 and T-1224 (archived), a soldier holds its post past its thirst hold mark.

## What to do

Trace the seed from about day 235 on 2446a7f8 or the branch's merge, with `THREE_YEARS_WATCH` on the soldier: its squad and order, the alert and the locks, what drink it could reach, and why step 5 of 10 § Behavior selection held it. Fix the rule or the script's posting, with a unit test that fails without the fix.

## Tests

The seed at shift 0 passes; a unit test of whatever rule or script line changes.

## Progress (branch t-perf-1217)

- Traced on 2446a7f8 (measure runs 50062160131 with `THREE_YEARS_WATCH=117441084`, 50067022639 with the brain's selection logged). Day 237: a sprung ambush's gloam archer came into the gatehouse shaft, and the hearth alert locked the gate above and the second line below. Katla Hearthaxe's squad was sent to kill it; her training sword never hurt it, and its blows bruised her lightly now and then. She fought it at 34,16,31 from tick 283565. Her rest went critical at 284901, and she slept on the floor at her post. Her thirst went critical at 287101. From then on step 4 of 10 § Behavior selection tried a drink every hour and found none it could reach: `canServe` was false, with 258 drinks in the fortress behind the line. Six dwarves were at a critical thirst when the look before the all-clear opened the doors at 288520. She drank at 288551.
- The rules held (T-1155: a locked door blocks everyone; a soldier shut in at its post goes without). The gap was the script's: T-1175 brings the squads below a raid's line after a day only while no hostile stands in front of it, and here the hostile stood in the shaft with them.
- Script (`test/scenarios/three_years_fortress.ts`, `shutBetween`): with a threat on the map, the line now opens for a dwarf in front of it at a critical thirst or hunger, whatever stands in front of the line with it (`starvingInFront`). It locks again once none is. Test `test/unit/t1306-shut-in-thirst.test.ts` fails without the change.
- `p4-5`@0 passes with the change on master's timeline (a7544b6a5, run 50072175489), where the ambush of day 237 does not come, and on 2446a7f8's (run 50076981234). Paired sweep: base 50103293787 (a7544b6a5), branch 50138678984 (4442c9602, which also holds master's changes up to 58474213e). **Paired verdict: pass.** Deaths +5 (+0.39 noises), living -9.75 (-0.27 noises); nothing at 1.5 noises or over. The twenty-seed verdict passed too (living 1178.25, deaths 109.5, need deaths 0.5).
- One sweep job failed: p2-5 at shift 100 stalled at seven dwarves with no hearth hall (T-156 witnesses). Master at 58474213e, without this change, fails the same (run 50174720833), so it is not T-1306's: [T-1347-p2-5-shift-100-no-hearth-hall](../../work/T-1347-p2-5-shift-100-no-hearth-hall.md).
