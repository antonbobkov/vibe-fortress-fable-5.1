# T-1253 — A weave order waits on threads of three materials while the spin order calls them stocked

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
