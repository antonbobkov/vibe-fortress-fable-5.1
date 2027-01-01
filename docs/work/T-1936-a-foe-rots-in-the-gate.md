# T-1936 — A fallen raider lies in the gate for two weeks and rots

**Source:** [play-test 74](../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** rule to weigh · **Severity:** low to medium · **Size:** S · **Status:** open

## What happened

The captain of the first raid fell on the trap in front of the only door. His body lay there 14 days: "Haul corpse 6, open 14 days: 29 more urgent jobs first." Then it rotted, and the miasma hung in the doorway that everybody uses. I had to find the job and raise it by hand. In Summer of Year 3 a second one, a picklock on the same trap, did the same.

The words in Jobs were right. What is missing is that a body which will rot in a doorway is more urgent than one on the moor.

## Proposal

The haul of a foe's or beast's body that lies inside the hall, or within a few tiles of a built door, takes the priority of ordinary work from the second day on, when a refuse pile or a pyre takes it. Bodies farther out stay as they are. Dwarves are not touched by this; they have their burials.

It moves halls, so it needs a paired sweep.

## How often (1 January 2027, before the change)

In the 1,086 saves of play-tests 37 to 74 (38 sets; several go on from one hall, so this is a rough count) 1,379 bodies of foes and beasts lie on no stockpile. Within five tiles of a built door: 303 under a roof, 157 of them for 3 days or more when last seen and 56 for 14 or more, in 24 of the 38 sets; 128 in the open, 53 of them for 14 or more.

## What decides, written down before the sweep

Twelve long halls of nine years (`long_halls.test.ts`, `W_BODIES=1`), each on commit 4b386b067 (with T-1934, without this) and on the change, in one run.

- *It works* if the days a body lies in the way go down, the interval of 95 in 100 clear of 0. If not, the rule is left out.
- *No loss* if none of these is worse with its interval clear of 0, and the mean loss is under 3%: things made, jobs done, wealth, mood; and if no more dwarves stand in miasma.
- Deaths are shown and do not decide: single halls swing by 8.5 by chance.

## Done when

In a test a body beside the door is fetched before an old haul of stone, one out on the moor is not; the sweep shows no loss; 13 says so.
