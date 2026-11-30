# T-850 — The crowd at the gate: a party waits on one tile

**Source:** [T-834's blast trap arena](../../reports/audits/2026-11-30-t834-blast-trap-arena.md) · **Size:** S to M · **Needs:** — · **Status:** open

## Why

In T-834's arena a raid of 22 (and a siege of 42) at a locked gate at the end of a corridor one wide waits for its leader with every other member on **one tile**, four tiles behind the leader (`47,34×21` in the trace). One powder keg under that tile kills 21 of 22 raiders and 34 of 42 of the siege, 24 of 24. The trap is meant to be strong (design § 9, question 7), but the crowd on one tile is the threats AI's loiter placement and the crowding rule (22), not a choice of the trap, and it makes any area weapon at a gate (a blast trap, a keg the Gloam's own crew brings, a dropped cask) far deadlier than the raid's size suggests.

## What to do

- Read 18 § Party AI (loiter) and 22 § Crowding: why the loiterers settle on one tile rather than spreading over the tiles near the leader.
- **Decided (orchestrator, 2026-11-30, under the owner's rule to decide without asking): spread them.** Loitering members spread over free tiles within a few of the leader, in a clump, not a stack. One keg under a raid's crowd should still be a strong answer, but 21 of 22 on one tile makes every area weapon at a gate a wipe and reads as a bug, not a trade-off. The fun-features row "The Gloam queue politely" stays as a record of what T-834 found. Re-run `t834_blast_trap_arena` (`-f suite=perf -f file=test/perf/t834_blast_trap_arena.test.ts -f perf_env="T834_ARENA=1 ARENA_OUT=out/arena.jsonl"`), the paired sweep and the defence check, and report how many a keg now takes.
