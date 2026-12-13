# T-1151 — Soldiers stand frozen on duty for two days in the twenty-seed sweep

**Closed:** 2026-12-12, in 935e85a8.

**Source:** T-1140's base sweep, measure run 49019148827 on master `e17ffb14` (2026-12-12) · **Size:** M · **Needs:** — · **Status:** open

## Why

25 of the 80 seed-shifts of master `e17ffb14`'s sweep failed their T-176 invariants with 27 `dwarf.frozen-2d` findings: a dwarf `duty/On duty` (21), `retreat/Retreating` (5) or once `work/Train animal`, standing on one tile with the same target for two days, its hunger, thirst and rest high (rest 79 to 90). Perils 2 and 4 only, from tick 75600 (`three-years-p4-1`, shift 50) into year 3. The verdict job still passed (pooled 20 / 7 / 0 / 1256 living / 143.75 deaths), since an invariant fails its seed's job and not the verdict. The last sweep before it, T-1096's `2898afdd` (run 48646379391, 2026-12-10), had every seed job green, so one of the 28 merges between it and `e17ffb14` brought it. The first suspect is T-1128 (`a626ec61`, longer stretches of work between sleeps and meals), a rule change of 10's needs merged with its paired sweep still to run on master.

A soldier that serves no need for two days at a high rest and hunger is a real fault in play, not only in the script: it neither eats nor sleeps while the alert holds it.

## What to do

Bisect the range by sweeping (or by `measure.yml -f suite=scenario` on one failing seed-shift, such as `three-years-p2-3` at shift 100, frozen from tick 340800) the merges between `2898afdd` and `e17ffb14`, T-1128 first. Trace the frozen dwarf on the commit that brings it: why its duty holds over its needs (10 § Behavior selection, `dutyHolds`) or why its retreat finds no shelter it can reach, and fix that rule, with a unit test that fails without it.

## Closed (2026-12-12, branch t-frozen-soldiers)

**Cause: T-1128.** `three-years-p2-5` at shift 0 freezes on master (trace run 49037762391) and not on T-1128's parent `6685e2ec` (run 49037767084). Nothing in the rules was broken: an alert's order held a soldier's want-level hunger, thirst and rest until critical, and a shelter with no free bed held a civilian's rest until critical, as 10 § Behavior selection said. T-1128's slower rates moved critical from about 18 hours awake to 45–60 for these soldiers (Ylva Marbleshield, Endurance 73, came to her post with rest 0 and stood there from tick 146114 through a four-day hearth alert).

**Fix: the hold mark** (`HOLD_MARK_SHARE` 0.5, 10 § Tuning constants): an order holds a want only halfway from its want threshold to its critical one (hunger and thirst 67.5, rest 75, where 15 already counts it neglected); past it the soldier serves its wants and returns to its post, unless a hostile is in sight. A sheltering civilian whose rest passes the mark sleeps on the shelter floor rather than wait awake to critical and walk out to a bed. Both select again each hour past the mark. The holds last about as long in hours as before T-1128; its pacing is unchanged. The `dwarf.frozen-2d` invariant and its two-day window are unchanged.

**Tests:** `test/unit/dwarves/hold-mark.test.ts` (the marks; hunger and rest held below and served past them; a hostile in sight still holds; the shelter floor sleep; Ylva's post from the failing seed, three days watched by the invariant). Four fail without the fix.

**Follow-ups:** [T-NEW critical thirst at a post](../../work/T-1155-critical-thirst-at-post.md) (Lida Hearthgate, `three-years-p2-1` shift 50, run 49037764809) and [T-NEW training job holds its worker's wants](../../work/T-1156-training-job-holds-wants.md) (`three-years-p4-5` shift 150).
