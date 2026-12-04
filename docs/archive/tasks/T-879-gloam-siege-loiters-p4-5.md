# T-879 — A Gloam siege loiters over ten days with its goal unreachable on three-years-p4-5 (master)

**Closed:** 2026-12-04, in 3072b827, b28057eb.

**Source:** [T-875](T-875-cave-strip-zone-rejected.md)'s paired sweep: base run 47065842145 at master `d99ec031` (branch `t872-base`) and change run 47069156647, job `sweep (p4-5, 50)`, the same on both sides · **Size:** S · **Needs:** — · **Status:** open

## Why

The T-176 invariants fail at the end of `three-years-p4-5` at shift 50, on master and with T-875 alike (T-875 moved no timeline):

`party.active-over-10d (siege/loiter) from tick 222000: party 50332596 gloam siege state loiter since t216382 arrived t208801 members 36/41 size 31 loot 40 goalUnreachable=true`

A siege that can reach no goal stays in `loiter` past ten days instead of leaving or digging in.

## What to do

- Play the seed-shift on GitHub to tick 222,000 and find why the party neither leaves nor finds a way (18 § Sieges: a party whose goal is unreachable; the siege breakers of T-827 are new on this timeline). Fix the rule the party misses, or the invariant if the loiter is designed.

## Cause

A trace of the seed-shift at master `9eb165b9` (run 47245630338: T-861's probe `test/perf/t861_siege_probe.test.ts` with `T861_PROBE=1 T861_FROM=172 T861_DAYS=187`, on branch `t879-base`; no code added) reproduces the failure with the same party and ticks. Party 50332596, a siege of 31 and its breakers (41 members):

- It arrives at t208,801 and loiters at the locked iron gate from **t208,977**, its goal out of reach. Its breakers' work holds the clock the full three days (hold 3,600 by t215,000), so this loiter would have ended at t218,577.
- The ram breaks the iron gate (t210,758). The goal moves on to the second line below the stair (0,0,-6), still out of reach, and the party stays in the same loiter. A wall breaks (t213,854). The goal moves on to 1,-2,-6, still out of reach, in the same loiter.
- The broken wall lets it see dwarves it can reach: it goes to **engage** at t214,017. It kills about twenty dwarves in the gatehouse and below (the fortress is all but gone by t216,277). Each time it runs out of targets it goes back to `approach` and finds the same goal, 1,-2,-6, still out of reach.
- It **loiters again at t215,382**, and again at **t216,382**, each time on the same loiter tile and with a **fresh five-day clock**. Neither was a stall (`stalled` was never set): engage ran out of targets, `approach` chose the same goal, the leader stood on it, and after `ENGAGE_IDLE_TICKS` it loitered.
- The third loiter ends at t222,431 (retreat): 13.6 days on the map. The invariant fires at t222,000, ten days after the party was first seen.

The rule the party misses: T-861 gave a party one stay at a goal it can reach, and left a loiter at a goal out of reach a clock of its own, meant for a **second line** after a broken gate (T-822). But a loiter at a goal out of reach also got a fresh clock when the party had only been drawn into a fight and came back to the **same** line, with nothing broken in between. The breakers worked as designed (the ram, the wall). The leave condition fired, but only on the third clock. The goal search was stable (the same tile each time). The loiter is not designed: a fight bought the siege two more stays.

## Decision

- **A fight buys no new stay at a line.** The party keeps its last loiter at a goal out of reach (`Party.lineLoiter`: its start, hold and loiter tile, saved; the tile follows the goal while that loiter lasts). A later loiter at a goal still out of reach, on that same tile, goes on with that loiter's clock and hold. A loiter on another tile (the goal moved on because a line broke) still starts its own clock, as T-822 meant for a second line. The fight's time counts toward the stay, as T-861's rule counts it at a reachable goal. (18 § Party AI, Loiter; § Siege breakers, the loiter clock; § State.)
- **Keyed by the loiter tile, not by "a breach since".** The wall that broke at t213,854 fell during the first loiter, so a rule of "no breach since the last loiter began" would still have given the second loiter a fresh clock. The tile is what changes when a line falls (the goal moves on to the next one), and what stays the same when it does not.
- **Not changed:** a line broken *during* a loiter, with the goal still out of reach, moves the goal on without a new clock (the gate here). That is the code as it was, and it keeps the stay short. T-822's "a second line has a clock of its own" applies to a loiter that begins there. The invariant stays as it is: the stay was not designed.
- Unit test `test/unit/threats/t879-fight-buys-no-stay.test.ts`: a raid at a locked gate that is drawn into a fight late in its loiter goes home on its first clock (this fails on the old rule, which waits a full loiter more), plus the rule's boundaries on a party record. T-861's record test now gives its second line a loiter tile of its own (the commit's `Expectations changed:`).

## Measurements

- **Trace on the change** (run 47296241312, the same probe at `t879-siege-loiters`): the timeline is the same up to the second loiter (t215,382). That loiter goes on from t208,977 with its hold of 3,600, and so does the third (t216,382). The siege retreats at t218,581 and is gone at t219,025, 8.5 days after it arrived, with no invariant hit. The fortress's dead in the window are the same 26 events on both sides: the fortress was already cut down in the fights.
- **Paired sweep**: run 47296221676 at `3072b827` against base run 47245505549 at `9eb165b9` (master, branch `t879-base`). **16 of 80 timelines moved**. Deaths 170 → 169.25 (-0.75, ± 3.25, -0.23 noises), living 1053.25 → 1059 (+5.75, ± 5.8, +0.99 noises); deaths rose in 5 seed-shifts and fell in 6 (-0.3 noises). **Verdict `pass`**, nothing at 1.5 noises or over. The largest movers are at peril 4, both ways (p4-4 at 100 +6 deaths, p4-6 at 0 -6, p4-6 at 150 -5, p4-1 at 150 +5): a siege or raid that fought and came back to its line now leaves sooner, which moves the timeline after it. Peril 0 is untouched. **`sweep (p4-5, 50)` passes its invariants** on the change and fails them on the base (the base run's only failed job).
- **Defence** (`defence_seeds`): run 47296226174, `defence-verdict` **pass**, 6.50 of 8 seeds turn every raid back (mean over the cadences), a soldier killed 6.63.
- **Instrument**: run 47296231053, verdict **pass**; pooled row 13 | 8.5 | 9.63 | 151.25 | 9.13 | 0 | 0 | 0.
- **CI** (`ci.yml`): run 47296236386 at `3072b827`, `success` (e2e: 47 passed).
- **Local**: lint, typecheck, `content:check`, `strings:check`, `interface:check`, `docs:check`; `test/unit/threats` with the new test, `test/golden/world-hashes.test.ts`, `test/unit/t176-seed-hashes.test.ts`, `test/unit/world-hash-script.test.ts`, and the save tests (41 files, 240 tests). World hashes did not move.
