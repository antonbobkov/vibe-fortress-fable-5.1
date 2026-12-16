# T-1253 — A weave order waits on threads of three materials while the spin order calls them stocked

**Closed:** 2026-12-16, in 9c2633656.

**Source:** play-test 16 (`reports/audits/2026-12-16-playtest-16.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

Silverstair (year 3, 72 dwarves) has two standing orders at Loom #1: "≥2 Spin coarse thread" and "≥14 Weave cloth". Weave cloth takes "2 thread (same material)". The stock held three thread: one nettle, one wool and one flax.

- Orders said "≥14 Weave cloth · waiting for thread (3)" and "≥2 Spin coarse thread · stocked (3)". The detail line under the list said "Waiting for thread (3 available) — order at a loom": it sends the player to the loom whose own spin order is satisfied (`reports/audits/2026-12-16-playtest-16/weave-waits-mixed-thread.webp`).
- Stocks showed the three single threads, each on its own row.

So neither order runs. The spin order counts all thread toward its keep-level, whatever the material, and stops. The weave order cannot start, because no two threads share a material. The fortress makes no cloth, and nothing on screen says why. "Waiting for thread (3 available)" reads as a bug: three are there and the recipe takes two.

The jam is not for ever. By Spring 8 of Year 4 the spin order was in progress again, the weave line read "waiting for thread (2)" and it still waited, and by Spring 26 Cloth had reached 14. But it held from Autumn 23 to Spring 8, a whole season, with Cloth at 10 the whole time.

## What to do

- **The waiting line.** When enough units are in stock but no single material has enough, a work order says so: "waiting for 2 thread of one material (1 nettle, 1 wool, 1 flax)". The Orders detail line, the workshop's job line and the building panel say the same. This follows panels.md's rule for a short input, which already names a shortfall.
- **The keep-level (decide).** A keep-in-stock order whose output feeds a same-material recipe could count only the largest single-material stack toward its level. The smaller fix is to leave the count alone and let the waiting line above tell the player. Pick one.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Jobs (j) (the blocked-input line, near "A job blocked for its inputs names the input that is short") and § Orders (o) (`Waiting for … (N available)`): the same-material case.
- `docs/02-systems/12-*.md` (keep-in-stock orders): only if the keep-level rule changes.

## Tests

- A UI test: three thread of three materials, and a weave order. Its Orders line names the one-material shortfall, not "(3 available)".
- If the keep-level changes: a spin order with "keep ≥2", and one nettle, one wool and one flax thread, is not "stocked".

## Decision

Both: the keep-level changes, and the words tell the truth.

- **The keep-level.** A `maintain` order whose threshold is no more than a waiting order's same-material input takes is a feeder for it: at its threshold it stays runnable while that order waits on its output for want of one material (an order that would run by its count, at a workshop that is not suspended, or global, whose `sameMaterial` input takes the order's output type and has enough units but too few of any one material). It runs until one material of its own stock has as many units as that input takes, so it cannot run away: a spin order whose fiber makes a thread the weave cannot take stops at two of that thread. Without a waiting order nothing changes ("≥2 Spin coarse thread" is stocked at two thread of any materials). Counting only the largest single-material stack, always, was rejected: it changes what every keep order of a mixed output means (a "keep 14 thread" order would spin until 14 of one plant).
- **Why only a feeder's keep-level.** A keep-level above what the waiting input takes of one material is a stock the player keeps for its own sake ("keep 35 drink" for the dwarves beside a distill order waiting for 20 drink of one material): it stops at its level, and the words below tell the player why the distilling waits. Only a feeder (the spin order of 2 thread beside a weave of 2 thread of one material) spins on.
- **Sweep.** Paired with master's sweep 49778994201 (the same sim, fadace73b), the change (run 49839353267) passes: deaths −4 (−0.96 noises), living −1.75 (−0.41 noises), deaths up in 6 seed-shifts and down in 12, 49 of 80 timelines moved. The unbounded first version (run 49804909407) played the same 80 timelines. A first pairing against 49779014585 read as a cost (living −85.75), but that run was a studies-off sweep (`DEEPHOLM_STUDIES=0`), not master's.
- **The words.** A same-material input with enough units but too few of one material reads "needs 2 thread of one material (1 flax, 1 wool, 1 nettle)" on the Orders row and in Add order's note, and "Waiting for 2 thread of one material (1 flax, 1 wool, 1 nettle) — order at a loom" in the full status and the workshop panel. The keep order spinning past its level no longer reads "stocked (3)": it reads as any order that runs (queued, in progress, or waiting for its own fiber), through a new reader, `workshops.oneMaterialWait(order)`.
