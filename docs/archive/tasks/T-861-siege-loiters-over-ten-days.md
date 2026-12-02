# T-861 — A siege loiters at the gate for over ten days on master after T-850

**Closed:** 2026-12-01, in a7da32fd, 09a9bc72, bdd28dec.

**Source:** the shared base sweep on 5fddca1c (run 46659523366, job `sweep (p4-5, 50)`), and the same failure on T-859's sweep (46661181327) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p4-5` at shift 50, T-176's invariant fails on master 5fddca1c (T-855 and T-850 merged) and on T-859's branch alike:

`party.active-over-10d (siege/loiter) from tick 222000: party 251659269 gloam siege state loiter since t216481 arrived t208801 members 35/38 size 29 loot 37 goalUnreachable=false`

The earlier base sweeps on 7ab7f4bc and 76e8b34f ran all 80 seed-shifts clean, so the change came with T-850 (a waiting party spreads round its loiter tile; a door is no loiter place, and the walk outward does not pass one) or T-855 (the test player's gallery and kennel changes). A siege that waits at a locked gate is meant to break it, give up or go home (18 § Sieges); 35 members loitering more than ten days do none of those.

## What to do

- Run `three-years-p4-5` at shift 50 on GitHub (`measure.yml -f suite=scenario`, or the sweep's single seed), trace the party from its arrival at t208801: where its members stand, what its breakers do, and why the loiter does not end.
- Fix the cause in the threats AI (or the script, if the script holds it in place), spec the rule, and add a unit test.
- It changes a siege's timeline, so a paired sweep with base 46659523366.

## Trace

Probe `test/perf/t861_siege_probe.test.ts` (`T861_PROBE=1`; seed, peril, shift and days by `T861_SEED`, `T861_PERIL`, `T861_SHIFT`, `T861_FROM`, `T861_DAYS`), Measure run 46773750043 at `09a9bc72` (master `601ca70a` and the probe): it plays the sweep's timeline and reproduces the finding at the same tick, 222,000.

- On this timeline the fortress is already broken when the siege comes. The day-171 raid (19) took 7 dwarves; the base sweeps had no death at all on `p4-5` shift 50, and T-850/T-855 only moved the timeline here.
- The siege (29 and its breakers, 38 members) arrives at t208,801, fights in the yard and loiters at the locked gate from **t209,115**, goal unreachable. Its dog hears the picklock (t209,144); two walls fall to it (t212,015, t215,025).
- At t215,181, with the first loiter's five days nearly spent (6,066 ticks), the second wall opens a way: it engages, and at once stalls (the stalemate clock has run since the first fight, six days before), so it loiters again at t215,231 with a **fresh clock**. A tile change then makes the hearth reachable: approach at t216,081 (timer discarded), and at the hearth, with the fortress being cut down round it (20 dwarves dead on days 180-181, extinct on day 182), a **third loiter from t216,481, fresh again**: five more days at an empty hearth with every member already holding loot (37 for 35 living).
- It retreats at t222,481 and is gone at t222,921: 11.8 days on the map, two full loiters. The members never fail to reach their places; the clump (T-850) is not involved. The loiter does end; it is simply the second one.

The cause is the rule, not the spread: each loiter had its own clock (T-822 meant that for a siege at a second line after a broken gate), so a breach late in a wait bought the whole wait again at the hearth.

## Decision

Decided here (no owner question): **a party has one stay at its goal.** The clock and breaker hold of a party's first loiter are kept (`Party.firstLoiter`, saved; missing in an older save, the current loiter is taken as the first); a later loiter at a goal the party can reach (the hearth, through a broken or opened line, or back from a fight, with no one to strike) goes on with them. A loiter at a goal still out of reach (a second line) keeps its own clock, as T-822 measured. A breach buys the way in, not a second stay. The rule is in 18 § Party AI, Loiter, and § Siege breakers' loiter clock points to it.

Not changed: the stalemate clock that ran through the five days' wait and stalled the siege the moment it broke in (18 § Engage counts it "through every return to approach or loiter and back"). A stalled party's members still strike what they reach, so it cut the fortress down all the same; noted, not a fault.

Unit test: `test/unit/threats/t861-one-stay.test.ts` (a raid that gets through its gate 300 ticks before its loiter ends goes home on that clock, not a full loiter later; fails without the fix, 4,732 against under 3,301; and the rule's boundary on a party record).


## Measured

- Paired sweep, run 46784613824 at `a7da32fd` (branch on master `601ca70a`), against base run 46659523366 at `5fddca1c`: **1 of 80 moved, deaths +1.25 (± 1.25, 1 noise), living -1.25 (1 noise), rises 1 against 0 falls, verdict `pass`**. The one mover, `three-years-p2-7` shift 0 (+5 deaths), is T-859's (merged in `601ca70a`; the same mover in T-859's own sweep 46661181327). Paired with T-859's sweep, this change moves **0 of 80** timelines: the rule only takes effect after a party's second loiter at a reachable goal, which on these timelines comes only once the fortress is gone. Every seed job passed its invariants, `three-years-p4-5` shift 50 among them (the siege now leaves at its first loiter's time); the sweep's own pooled verdict passes.
- Annual instrument: run 46784624909 at `a7da32fd`, pooled median 13, worst 9.75, living 154.63, `pass`.
- Defence check (`defence_seeds`): run 46784635836 at `a7da32fd`, turned back 7.00 of 8, a soldier killed 6.25, `pass`.
- Local: typecheck, lint on the changed files, `strings:check`, `content:check`, `docs:check`, `interface:check`, the docs links test and `test/unit/threats` (163 tests) pass.
