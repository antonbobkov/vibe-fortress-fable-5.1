# T-1536 — A soldier stands two days at his post, parched

**Closed:** 2026-12-23, in 0938d57b1.

**Source:** the unquiet dead in the sweeps (`reports/audits/2026-12-23-unquiet-dead-sweeps.md`), seen in one timeline · **Severity:** low, seen once · **Size:** S · **Needs:** nothing · **Status:** done, nothing to build: T-1515 fixed it

## Why

In `three-years-p4-2` at shift 50, played on master `07d123770` with the remembered dead switched off (run 51469695910), the check `dwarf.frozen-2d` failed: a soldier on duty stood in one place for two days, thirst 91.2, while a raid's alert was up. A soldier should leave his post to drink long before that. Nobody has looked into it.

## What to do

- Play the timeline on the current code; close the task if it no longer happens.
- If it does, find what kept him from drinking: no drink within reach behind shut doors, the watch's own rule (`WATCH_HOURS`), or a job that is offered and refused each tick.

## Done when

- The cause is known, and he drinks or has a reason the player can read.

## Decision

2026-12-23, t-fix-parched. **The same run, dwarf and tick as [T-1515](T-1515-former-soldiers-keep-the-weapons.md), which found the cause and removed it** (in `0938d57b1`, after the commit this was seen on). Traced again on that commit (run 51521993698), with what she could reach to drink:

- She was fighting, not waiting. At tick 318340 six soldiers met one Gloam warrior on the gatehouse stair, at (33,15,27). They held training swords: every logged blow on him did 0 damage.
- At tick 318540 the script locked the second line behind them. From then on no drink could be reached from the stair, with some 200 in the halls. She went on looking (her critical rest was served there, on the floor, twice), and drank nothing until he killed her on day 270.
- **What removed it:** dwarves who leave a squad hand in their kit, so the squad has real weapons to take up. The spears and short swords of this fortress had stayed with the militia it replaced.
- **The current code** (`0de490821`): the seed-shift passes its checks with the remembered dead on and off (the same run). The timeline is another one by then, so the pass alone proves little; the cause is what counts.
- **What the player reads** when locks do keep a soldier from his drink, which the rules allow (10 § Eating and drinking): an alert, "Thirsty: 1 cannot reach drink behind the locked doors" with his squad on the Military panel, and "Shut in" in the Units list, all from thirst 85 (`test/unit/ui/t770-squad-cut-off-by-locks.test.ts`). No rule was changed.
