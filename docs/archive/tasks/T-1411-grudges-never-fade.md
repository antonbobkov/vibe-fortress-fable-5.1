# T-1411 — Grudges never fade; the grudge written lasts "2 days", and `GRUDGE_DAYS` (28) is unused

**Closed:** 2026-12-22, in bd0cce1de.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor · **Size:** S · **Status:** done

## Why

10 § Relationships: "A sulk argument (15) adds a grudge; grudges fade after `GRUDGE_DAYS`" (28). The code (`src/systems/dwarves/index.ts`, the `argue` sulk) writes `{ id: b, untilTick: ctx.tick + 2 * TICKS_PER_DAY }`, and nothing in `src/` reads `untilTick` or prunes a grudge. `GRUDGE_DAYS` is defined in `src/systems/dwarves/constants.ts` and used nowhere. So every grudge stays in the look panel for the rest of the game, and the expiry written on it is 2 days, not 28.

The mirror test pins `GRUDGE_DAYS` = 28 in the constants file, which is why the table check passes on a dead constant.

## What to do

Write `untilTick: tick + GRUDGE_DAYS × TICKS_PER_DAY`, and drop expired grudges on `DayPassed` (an argue between the same pair renews it). Saves keep their grudges; an old save's 2-day grudges simply expire at the next day.

## Spec

- `docs/02-systems/10-dwarves.md` § Relationships, `GRUDGE_DAYS`.

## Tests

A unit test: an argue makes a grudge on both sides; it is there 27 days later and gone after 28; a second argue on day 20 keeps it to day 48.

## Decision

(t-mood-numbers, 2026-12-22.) As the file says: a grudge is written to `tick + GRUDGE_DAYS × TICKS_PER_DAY` and dropped at the first `DayPassed` at or after it (`fadeGrudges`, `src/systems/dwarves/ties.ts`); another argument between the pair renews it. Old saves' 2-day grudges expire at the next day.
