# T-892 — The second line is unlocked with a raid at the stair's foot

**Source:** the peril-4 death trace of master `2292de52` (branch `t-p4-death-trace`, the six-year probe with `T890_ECHO`; runs 47409998521 and 47415331232) · **Size:** S · **Needs:** — · **Status:** open

## Why

`three-years-p4-5` at peril 4, breakers on, lost its whole fortress in Year 4: 19 living, all 19 dead on days 351 to 353 (16 bled out, 3 killed), every one on the hall level or the level under it. A three-year-script gap; the door rule it meets is noted below.

- Day 346 a siege's sapper broke into the soil at (7, −6, −1). T-884's rule locked the second line outright (`locked`), the siege loitered at the stair's foot (0, 0, −6) for five days, and on day 348 its breaker broke the gate's north door. Day 350 a raid of 19 arrived and came down the open shaft to the stair's foot too, and an ambush of 8 joined them there.
- Day 351, tick 420620: the siege left the map (looted). With no tunnel's party on the map, `keepInnerLine` set the line from `locked` back to `lock_on_alert`, with the raid and the ambush (31 Gloam) standing at the stair's foot, against the doors. 14 starts a door's grace again on `SetDoorMode`, and a door does not lock with a creature in its doorway: by tick 420740 the parties stood on the west door's tile (−1, 0, −6), the other three doors locked at 421060 (400 ticks, the full grace), and the west door never did. Every dwarf of the halls died in the next two days.
- The rule is `shut = … (tunnelInFront(w, state, true) || oldTunnel)`: the line is locked outright only for a tunnel. `hostileInFront` exists (T-884) and was true the whole time.

A smaller case on `three-years-p4-1` (run 47415336171): on day 399 the line, locked when a sapper's tunnel was heard close, went back to `lock_on_alert` at tick 478020 when the sapper's dig ended, with the raid of 24 in the gatehouse; it stood unlocked to 478500.

## What to do

- In `keepInnerLine`, once the line is locked outright, keep it `locked` while any hostile stands in front of it (`hostileInFront`) or a raid, siege or ambush that came down to it is on the map, and set it back to `lock_on_alert` only when the alert is calm or the parties are gone. A player who has locked the inner doors on a siege does not unlock them with another raid at them.
- Note in the work whether 14's restart of the grace on `SetDoorMode` from `locked` to `lock_on_alert` under a standing `hearth` alert is the rule meant (19 § Hearth alert retreat says the grace starts when the `AlertChanged` to `hearth` is handled; a door already shut by the player has no grace left to wait). If it is not, that is a rule fix with its own test; decide it here.
- Re-run the six-year probe `three-years-p4-5:4:1` and a paired sweep.
