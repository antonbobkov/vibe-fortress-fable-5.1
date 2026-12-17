# T-1306 — On `three-years-p4-5` at shift 0 a soldier stands two days on duty with thirst 99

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
