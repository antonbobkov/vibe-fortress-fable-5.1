# T-859 — A job's input shut behind forbidden traffic is claimed and given back for ever

**Closed:** 2026-12-01, in a535ef4c.

**Source:** [T-855](T-855-gallery-building-in-ambush-country.md) (§ Trace, the stuck jobs) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p2-3` at shift 150 (T-835's script) the gate gallery's room was shut by one forbidden tile, the kennel's corner (03 `SetTraffic`: a forbidden tile keeps every dwarf out, 22 § Costs). The labels of 22 do not see the forbidden set, so the room shares the label of the fortress outside it. Two corpses and two stockpiled items lay in the room. Their `bury` and `haul_to_stockpile` jobs cycled every 100 ticks for the rest of the run:

`Blocked:unreachable` → `Unblocked` → `Blocked:missing_input` (the item passed by once, `unreachableItem`) → `Unblocked` (the retry's input search, by labels, finds it again) → `Claimed` → the fetch walk fails → `Blocked:unreachable`.

T-176's invariant reports each as `job.unreachable-with-path` (the stand tiles are reachable; the input is not). The board already parts a tile from its worker when T-530's pocket of the forbidden set lies between them (`pocketOf`, `joined`), and T-489 treats an anchor that only forbidden traffic shuts off as waiting for the player. The input search (11 § Assignment step 4, 13 `findItems`) and the blocked job's retry do not: they find an item in a closed forbidden pocket as if it were reachable.

T-855 removed the script's cause (the kennel's corners open once it stands). A player can still shut items in a room by forbidding its doorway.

## Decision

The owner, 2026-12-01: the first option. The claim's input search and a blocked job's retry pass by an item in a different pocket of the forbidden set from the search's origin, so the job waits `missing_input` until the player lifts the traffic, as T-489's anchor waits. T-176's invariant is not taught to excuse the cycle. The check reads the board's `pocketOf`, found once per relabel, so it costs a map read per candidate item, and nothing when no forbidden tile closes a pocket.

## What to do

- In the claim's input search and in a blocked job's retry (`inputFound`, `retryOrigin`), pass by an item whose tile lies in a different pocket of the forbidden set from the search's origin, as the stand tiles are joined; the job then waits `missing_input` until the player lifts the traffic, as T-489's anchor does.
- Or decide that the cycle is the waiting (it costs a claim every retry), and teach T-176's invariant that an input shut off only by forbidden traffic is no fault.
- A unit test: an item in a room whose only doorway is forbidden, a haul job for it; the job does not cycle claims, and opens once the doorway is normal.
- It changes when jobs claim, so a paired sweep.
