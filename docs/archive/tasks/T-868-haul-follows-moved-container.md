# T-868 — A haul into a container still walks to where the container lay after it moved

**Closed:** 2026-12-03, in ffba93f2, fdc3f14a.

**Source:** [T-864](T-864-haul-unreachable-anchor.md)'s trace (`three-years-p2-5` shift 0) · **Size:** S · **Needs:** — · **Status:** open

## Why

A haul into an item container (a bin, a barrel) keeps, as its work tile, the tile the container lay on when the haul chose its slot. On `three-years-p2-5` at shift 0 the test player took the bin's tile out of its stockpile at t202,800. 13 then hauled the bin to another stockpile, but four hauls bound for it (4786, 4947, 4967, 5116) kept their reservations `c<bin>:<item>` and their work tile. On delivery, 13 leaves an item whose container has moved on the ground where it arrives (T-132, `deliver`), and the item is hauled again. Since T-864 a wall on that tile cancels such a haul. Without one, though, each haul is a wasted trip, and while it lasts it holds a reservation against a container that is somewhere else.

## What to do

- When a container leaves its stockpile, or moves (`placed` on 13's change listener), cancel the unclaimed hauls bound for it with `target_invalid` so their items find a slot again, or point them at the container's new tile if it is still on the same stockpile. Decide what happens to a claimed haul.
- Spec it in 13 § Stockpiles, and add a unit test.
- It may change timelines: run a paired sweep.

## Decision

Decided here, no owner question: **a haul into a container is cancelled with `target_invalid`, claimed or not, as soon as the container no longer lies where the haul would fill it**: on its work tile, on the ground of the haul's stockpile, with no job reserving it. 13 judges this on each items tick, beside the drop of stale slot reservations (`Hauling.containerMoved`), so every way a container can leave is caught: picked up, moved (to another tile of the same stockpile too), its tile taken out of the stockpile, destroyed, or reserved by a workshop or by its own haul. The slot is released, a carried item is dropped where its hauler stands, and the item finds a slot again.

- **Follow by re-slotting, not by retargeting.** 11 has no way to change a job's work tile, and a new haul made by the item's slot search gives the same answer: when the container is still the best slot (moved within its stockpile), the next haul goes into it at its new tile. Otherwise the item goes to whatever slot is best now, or waits in `noHome` until the container arrives on a stockpile (which returns `noHome`, as before).
- **A claimed haul is cancelled too**, as T-864's walled tile is. Its hauler would walk to the old tile and leave the item there; dropping it where it stands and hauling it from there is never the longer way.
- **Checked on the items tick, not on the change listener.** One stateless check over the slot reservations catches every cause (a stockpile resize moves no item; a reservation is a flag change) with nothing to save, and cancels no job from inside 11's own step. A stale haul lives at most 10 ticks.
- Not judged: a haul into a container filled from beside it (a built chest, `workTile 'adjacent'`), and a haul in `completing`. The delivery check (unreserved and on the destination stockpile) stays for a container that moved since the last items tick.

13 § Stockpiles and `algorithms/jobs-and-hauling.md` § Wants-hauling say so. Unit test: `test/unit/items/t868-haul-follows-container.test.ts` (moved within the stockpile, its tile left the stockpile, carried off and set down on another stockpile, a claimed haul, and a haul whose bin stays put); the first four fail without the fix.

## Measured

- Paired sweep: run 46982394898 at `ffba93f2` against base run 46981843841 at `2aa750de` (master, branch `t868-base`). **79 of 79 paired timelines moved** (hauls into barrels and bins are everywhere). **Deaths -20 (± 14.4, -1.39 noises), living -24 (± 30.13, -0.8 noises), 22 rises against 28 falls (-0.85 noises). Verdict `pass`**; nothing at 1.5 noises. The deaths fall at perils 2 and 4 (-6, -13.25); peril 0 gains 7.5 living. Largest movers both ways: p2-1 shift 100 -21 deaths, p4-5 shift 50 -20, p4-3 shift 50 +17, p2-1 shift 150 +14.
- Two seed jobs failed, one on each side, so they are not paired:
  - base `sweep (p4-5, 150)`: the script's `CreateZone` of a cave farm strip rejected as `bad_zone_tiles` at tick 392,400. Master's own fault; the change's timeline there ran clean. Filed as [T-875](../../work/T-875-cave-strip-zone-rejected.md).
  - change `sweep (p4-2, 150)`: the T-156 witness `gate walls built` missing at the end. A Gloam charge blew the gate door during a raid from day 325 to 331, and the wall's rebuild excuse, unlike the door's, is not counted again from each alert. Most likely a gap in the script's witness that a new timeline reaches; T-868 touches no building. Filed as [T-874](../../work/T-874-gate-wall-blast-witness.md).
- Annual instrument: run 46982405453 at `ffba93f2`. Pooled median 12.88, worst 8.5, living 150.5, wildlife-free 7.75 (reference 12.94, 9.63, 151.88, 9.38); `pass`.
- Defence (`defence_year` scenario): run 46982400440 at `ffba93f2`, `pass`.
- CI (`ci.yml`): run 46982411621 at `ffba93f2`, `success` (e2e: 47 passed).
- Local: typecheck, lint on the changed files, `strings:check`, `content:check`, `docs:check`, `interface:check`; `test/unit/items/` (with the new test), `test/unit/t536-walled-slot.test.ts`, `test/unit/t331-invariants.test.ts` pass. No saved state changes (the check is stateless), so the world-hash tests were not needed.
