# T-1151 — Soldiers stand frozen on duty for two days in the twenty-seed sweep

**Source:** T-1140's base sweep, measure run 49019148827 on master `e17ffb14` (2026-12-12) · **Size:** M · **Needs:** — · **Status:** open

## Why

25 of the 80 seed-shifts of master `e17ffb14`'s sweep failed their T-176 invariants with 27 `dwarf.frozen-2d` findings: a dwarf `duty/On duty` (21), `retreat/Retreating` (5) or once `work/Train animal`, standing on one tile with the same target for two days, its hunger, thirst and rest high (rest 79 to 90). Perils 2 and 4 only, from tick 75600 (`three-years-p4-1`, shift 50) into year 3. The verdict job still passed (pooled 20 / 7 / 0 / 1256 living / 143.75 deaths), since an invariant fails its seed's job and not the verdict. The last sweep before it, T-1096's `2898afdd` (run 48646379391, 2026-12-10), had every seed job green, so one of the 28 merges between it and `e17ffb14` brought it. The first suspect is T-1128 (`a626ec61`, longer stretches of work between sleeps and meals), a rule change of 10's needs merged with its paired sweep still to run on master.

A soldier that serves no need for two days at a high rest and hunger is a real fault in play, not only in the script: it neither eats nor sleeps while the alert holds it.

## What to do

Bisect the range by sweeping (or by `measure.yml -f suite=scenario` on one failing seed-shift, such as `three-years-p2-3` at shift 100, frozen from tick 340800) the merges between `2898afdd` and `e17ffb14`, T-1128 first. Trace the frozen dwarf on the commit that brings it: why its duty holds over its needs (10 § Behavior selection, `dutyHolds`) or why its retreat finds no shelter it can reach, and fix that rule, with a unit test that fails without it.
