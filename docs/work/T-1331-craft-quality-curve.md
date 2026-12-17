# T-1331 — A craft-only quality curve, so a fine craft is worth more than a fine meal

**Source:** T-1314 (play-test 22, the stone economy) · **Size:** S · **Needs:** owner decision on the numbers · **Status:** open

## Why

T-1314's decision asked that quality matter more for stone crafts. The quality multipliers are one table for every good (12 § Quality: ×0.5, 1, 1.5, 2, 3, 5), so raising them moves meals, furniture and arms too, and with them the wealth that gates migration. T-1314 doubled the craft multipliers only and left the table.

## What to do

- Give crafts (`craft/*`) their own quality multipliers, for example ×0.5, 1, 2, 3, 4, 6, so a masterwork figurine is worth a barrel of wine on its own; keep the shared table for everything else.
- Measure with `test/perf/t1314_economy_probe.test.ts` before and after.

## Spec

- `docs/02-systems/12-workshops-and-professions.md` § Quality, `docs/02-systems/13-items-and-storage.md` § Value.
