# T-902 — The three-year script's mason waits for months on stone out of reach

**Source:** [T-898's work file](../archive/tasks/T-898-gallery-open-to-siege.md), the gallery trace of `three-years-p4-2` at peril 4, breakers on (run 47494107332, T-891's `44d62882` with `T898_GALLERY`), and the six-year probes of master `4f191d17` and of T-898's change (runs 47489214469, 47546758308) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-2` the mason's list did not move for at least 50 days (days 324 to 374 of T-891's timeline): `make_stone_block`, a stone door, a table, a chair and the gallery's hatch stood unmade, with coffins and memorial slabs piling up in front of them (`make_coffin_stone` x33 on day 374, a dozen `make_memorial_slab`), and the workshop reported `out_of_reach` again and again. On master's timeline the same: from day 443 the gallery's walls of a stone counted to hand stood planned with their build jobs open for months, and on day 515 the mason's list was all memorial slabs and coffins, `out_of_reach`. The fortress had no raw stone a worker could reach, while the forge had 51 bars and the carpenter 52 logs.

A fortress of forty to fifty-six whose mason cannot reach stone makes no blocks, no stone furniture, no coffins for its dead (whose bodies then weigh on the living) and no hatch. T-898 works round it for the gallery (its hatch is asked of the forge or the carpenter, and its walls are placed again of whatever there is after a day), but not for the rest.

## What to do

- Trace where the fortress's raw stone lies on `three-years-p4-2` from day 300 and why it is out of reach: dug in a drift that was walled off (the soil lining, T-884/T-891), left in a tunnel the sapper dug, forbidden, on the far side of the locked second line, or never dug at all once the halls stood.
- Have the script keep its mason supplied as a player would (dig stone where the mason reaches it, or a stone stockpile beside the mason), and drop or reorder orders that have waited out of reach for days (the coffins and slabs the tombs keep asking for).
- Re-run the six-year probe `three-years-p4-2:4:1` and a paired sweep.
