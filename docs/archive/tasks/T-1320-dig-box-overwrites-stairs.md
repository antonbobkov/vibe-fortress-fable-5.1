# T-1320 — A dig box over a planned stair silently replaces the stair, and the hall below is cut off

**Closed:** 2026-12-17, in b2fe1f044.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 11) · **Size:** S · **Needs:** — · **Status:** open

## Why

Spring, Year 1: I designated a stair shaft at (50,52) from z27 down to z20, then a dig box for the workshop hall at z21 (x42–64, y50–56) across the shaft. The box replaced the shaft's z21 stair designation with plain dig, without a word. The shaft dug down to z21 and stopped; the levels below were unreachable and 162 jobs sat at "no path" until Day 13, when I found it and designated the stair again.

## What to do

- A dig box keeps the stair, ramp and channel designations it covers (they dig the tile too), or
- the status line says "Dig: 140 designated, 1 stair kept" / "1 stair replaced: [Ctrl+Z] undo".

## Spec

- `docs/02-systems/` designation rules (dig over an existing designation) and `docs/04-implementation/ui-screens/fortress-screen.md` § Designate.

## Tests

- A unit test: a stair designation, then a dig box over it: the tile stays a stair designation (or the status line counts it).

## Progress

- Built: a dig box keeps the stairs, ramps and channels already designated in it and counts them as skipped (`planned stairs kept`, `planned ramp kept`, `planned channel kept`). UI plan only: no sim change, so no paired sweep.
- Spec: 24 § Input model. Test: `test/unit/ui/t1320-dig-keeps-stairs.test.ts` (fails without the change).
- Gates: lint, typecheck, docs, strings, interface checks; local render, ui and golden suites (3231 passed); CI run 50070559503 green (unit 7365 passed, e2e 64 passed).
