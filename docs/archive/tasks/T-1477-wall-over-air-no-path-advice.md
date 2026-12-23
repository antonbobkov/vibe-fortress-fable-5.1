# T-1477 — Walls planned over the drop of a slope wait "no path", and the advice blames water, a locked door or undug rock

**Closed:** 2026-12-23, in 60f946c3f.

**Source:** play-test 31 (`reports/audits/2026-12-23-playtest-31.md`, finding 5) · **Severity:** minor — the job sits forever and the advice sends the player looking for the wrong cure · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Pinegate (`deep-5225-1` (25,19), cold steppe), glyph mode, Spring of Year 1. I dragged a courtyard wall at z33 across the north-west of the wagon, where the hill falls away to z32. Six of the planned wall tiles, (38,37)–(41,39) on z33, were over open air (the ground under them on z32). 14's `awaitsSupport` lets a wall be planned there, and they were. They stayed in the Jobs list as "Build wall x6 · no path" for days, while the ten tiles on solid ground beside them were built. Selected, the batch said:

> 6 jobs over (38,37)-(41,39), z33. [Enter] list them. No path: blocked by water, a locked door or undug rock. A Floor over water is a bridge: [b] Constructions.

There was no water, no door and no rock. As far as I could tell the trouble was a place to stand: each of those tiles' neighbours on z33 was open air too, and the ground a level below did not serve. I cancelled them and drew the wall a step east on the flat.

## What to do

When every reason the job is unreachable is that its site has no standable tile beside it on its level (or above, for a floor), say that instead: "No path: nothing to stand on beside it. Build a floor or a ramp next to it first, or move it onto the ground." Keep the water/door/rock line for the rest. (Whether a builder may build a wall from the ground a level below is a separate question for 14; this ticket is only the words.)

## Spec

- `docs/04-implementation/ui-screens/panels.md` (§ Jobs: the line that says why nobody has taken a job; `ui.jobs.reason_long.unreachable`).
- `docs/02-systems/11-jobs-and-labor.md` (what "unreachable" covers), if the reason needs a new kind.

## Tests

- A UI test: a wall planned over open air with only open air beside it on its level: the Jobs line names "nothing to stand on"; a wall behind a locked door keeps the water/door/rock line.

## Decision

2026-12-23 (t-pt31-minors): a new reader `jobs.standTiles(id)` (11 § Reader). A blocked `unreachable` job with no stand tile, whose place and its eight neighbours on its level hold no tile a walker could stand on (forbidden traffic aside, so a job shut in by forbidden tiles keeps the old line), says "No path: nothing to stand on beside it. Build a floor next to it first, or plan it on the ground." (`ui.jobs.reason_long.unreachable_footing`). Such a plan can be built: a floor laid beside it from the ground is a place to stand, which the line says; so no "never" is needed. Whether a builder may build from a level down stays 14's question (not changed). `panels.md` § Jobs.

Test: `test/unit/ui/t1477-wall-over-air-advice.test.ts`.

Verified 2026-12-23: ci.yml run 51319666959 green on 02fad5803 (e2e: 64 passed); world hashes unchanged; paired sweep measure.yml run 51319671109 against base 51274741427: pass (deaths +2.5, ± 2.06; living +4.25, ± 5.53; 11 of 80 timelines moved).
