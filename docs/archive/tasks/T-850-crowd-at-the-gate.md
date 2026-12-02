# T-850 — The crowd at the gate: a party waits on one tile

**Closed:** 2026-12-01, in 4ce40167, fbad6eb1, 3d82a58f, 23f918b6, 53a92437.

**Source:** [T-834's blast trap arena](../../../reports/audits/2026-11-30-t834-blast-trap-arena.md) · **Size:** S to M · **Needs:** — · **Status:** open

## Why

In T-834's arena a raid of 22 (and a siege of 42) at a locked gate at the end of a corridor one wide waits for its leader with every other member on **one tile**, four tiles behind the leader (`47,34×21` in the trace). One powder keg under that tile kills 21 of 22 raiders and 34 of 42 of the siege, 24 of 24. The trap is meant to be strong (design § 9, question 7), but the crowd on one tile is the threats AI's loiter placement and the crowding rule (22), not a choice of the trap, and it makes any area weapon at a gate (a blast trap, a keg the Gloam's own crew brings, a dropped cask) far deadlier than the raid's size suggests.

## What to do

- Read 18 § Party AI (loiter) and 22 § Crowding: why the loiterers settle on one tile rather than spreading over the tiles near the leader.
- **Decided (orchestrator, 2026-11-30, under the owner's rule to decide without asking): spread them.** Loitering members spread over free tiles within a few of the leader, in a clump, not a stack. One keg under a raid's crowd should still be a strong answer, but 21 of 22 on one tile makes every area weapon at a gate a wipe and reads as a bug, not a trade-off. The fun-features row "The Gloam queue politely" stays as a record of what T-834 found. Re-run `t834_blast_trap_arena` (`-f suite=perf -f file=test/perf/t834_blast_trap_arena.test.ts -f perf_env="T834_ARENA=1 ARENA_OUT=out/arena.jsonl"`), the paired sweep and the defence check, and report how many a keg now takes.

## Measured

- Arena (`t834_blast_trap_arena`, Measure run 46480756183 at `53a92437`; [report](../../../reports/audits/2026-11-30-t850-crowd-at-the-gate-arena.md)): one keg under the crowd kills **9 of 22** (was 21) and **19 of 42** of the siege (was 34); the oil 15 (was 21); every party repelled 24 of 24. The keg beside the gate now catches the clump's front: 7 killed, 12 knocked down, the raid repelled 24 of 24 (was looted 23).
- Paired sweep against master `00337475` (run 46480762086): first run 46480768371 at `53a92437`, deaths +37.25 (1.76 noises), living -55 (1.75); raiders' steps onto door tiles 520 → 1205. A loiter place in a doorway holds a door open against its lock (14), so doors are no places (`3d82a58f`). Second run 46545475030 at `3d82a58f`: **52 of 80 moved, deaths +29.75 (± 16.98, 1.75 noises), living -56.75 (± 31.75, 1.79 noises), rises 26 against 18 falls (1.21), verdict `trace`**; all at peril 4 (+34.5 deaths, -66.5 living), peril 2 -4.75 and +9.75, peril 0 unmoved; pooled 182.75 → 212.5 deaths, 1,052.75 → 996 living.
- The trace: in the 48 peril-2 and peril-4 timelines whose first raid or siege comes on the same day and size in both, after the same deaths, that raid's next five days kill 13 dwarves on the base and 12 on the change, and every one ends `looted` in both: the spread does nothing measurable to the first raid it meets. The timelines part a few raids later (from raid 4 to 8, a thief's or a raid's size), and the largest movers, both ways, are the year-3 breakthroughs of peril 4: of the peril-4 rise of 138 deaths over the four shifts, 65 come within three days of a tunnel breaking through, a lock picked or a gate rammed (246 → 311), and breaches rose 57 → 67. `three-years-p4-6` shift 50 (+32) ends extinct at day 306 after a tunnel and a picked lock at days 303-304; `three-years-p4-1` shift 0 (-24) is the same in reverse, its base dying at two tunnels. The script's defence against breakthroughs is T-835's.
- Re-measured on master after T-835's defence (base run 46592562973 at `ecf0c4b7`; change run 46606397503 at `5ce78080`, the branch merged with it): **52 of 80 moved, deaths +2.5 (± 16.21, 0.15 noises), living +6.25 (± 26.11, 0.24 noises), rises 21 against 27 falls (-0.87), verdict `pass`**. By peril: 0 unmoved; 2 deaths -3.25 (± 9.94), living +2.25 (± 17.54); 4 deaths +5.75 (± 13.02), living +4 (± 19.81). Pooled 201.5 → 204 deaths, 1,014.25 → 1,020.5 living. `three-years-p2-3` breaks a job invariant (a job blocked unreachable with a path) at shifts 0 and 150 of the base and shift 150 of the change: master's, not this change's.
- Annual instrument: run 46545483287 at `3d82a58f`, pooled median 13, worst 9.25, living 154.75, `pass`.
- Defence check (`defence_seeds`): run 46545479411 at `3d82a58f`, turned back 6.50 of 8 (rule 5), a soldier killed 6.25 (rule 4), `pass`.
- CI: run 46546112372 at `413492cd` (the branch merged with master `858cc352`): 5,305 unit tests and 47 e2e passed.
- The base sweep's own pooled verdict (run 46480762086 at `00337475`) fails the pooled bound on dwarf deaths (182.75 against 170.5): master's, not this change's; its 80 seed jobs are whole, and the pairing reads them.
