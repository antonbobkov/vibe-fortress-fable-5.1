# T-861 — A siege loiters at the gate for over ten days on master after T-850

**Source:** the shared base sweep on 5fddca1c (run 46659523366, job `sweep (p4-5, 50)`), and the same failure on T-859's sweep (46661181327) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p4-5` at shift 50, T-176's invariant fails on master 5fddca1c (T-855 and T-850 merged) and on T-859's branch alike:

`party.active-over-10d (siege/loiter) from tick 222000: party 251659269 gloam siege state loiter since t216481 arrived t208801 members 35/38 size 29 loot 37 goalUnreachable=false`

The earlier base sweeps on 7ab7f4bc and 76e8b34f ran all 80 seed-shifts clean, so the change came with T-850 (a waiting party spreads round its loiter tile; a door is no loiter place, and the walk outward does not pass one) or T-855 (the test player's gallery and kennel changes). A siege that waits at a locked gate is meant to break it, give up or go home (18 § Sieges); 35 members loitering more than ten days do none of those.

## What to do

- Run `three-years-p4-5` at shift 50 on GitHub (`measure.yml -f suite=scenario`, or the sweep's single seed), trace the party from its arrival at t208801: where its members stand, what its breakers do, and why the loiter does not end.
- Fix the cause in the threats AI (or the script, if the script holds it in place), spec the rule, and add a unit test.
- It changes a siege's timeline, so a paired sweep with base 46659523366.
