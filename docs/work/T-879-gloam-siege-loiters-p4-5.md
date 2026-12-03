# T-879 — A Gloam siege loiters over ten days with its goal unreachable on three-years-p4-5 (master)

**Source:** [T-875](../archive/tasks/T-875-cave-strip-zone-rejected.md)'s paired sweep: base run 47065842145 at master `d99ec031` (branch `t872-base`) and change run 47069156647, job `sweep (p4-5, 50)`, the same on both sides · **Size:** S · **Needs:** — · **Status:** open

## Why

The T-176 invariants fail at the end of `three-years-p4-5` at shift 50, on master and with T-875 alike (T-875 moved no timeline):

`party.active-over-10d (siege/loiter) from tick 222000: party 50332596 gloam siege state loiter since t216382 arrived t208801 members 36/41 size 31 loot 40 goalUnreachable=true`

A siege that can reach no goal stays in `loiter` past ten days instead of leaving or digging in.

## What to do

- Play the seed-shift on GitHub to tick 222,000 and find why the party neither leaves nor finds a way (18 § Sieges: a party whose goal is unreachable; the siege breakers of T-827 are new on this timeline). Fix the rule the party misses, or the invariant if the loiter is designed.
