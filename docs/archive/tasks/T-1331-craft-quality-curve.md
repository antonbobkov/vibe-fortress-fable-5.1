# T-1331 — A craft-only quality curve, so a fine craft is worth more than a fine meal

**Closed:** 2026-12-18, in a91fc1467.

**Source:** T-1314 (play-test 22, the stone economy) · **Size:** S · **Needs:** owner decision on the numbers · **Status:** open

## Why

T-1314's decision asked that quality matter more for stone crafts. The quality multipliers are one table for every good (12 § Quality: ×0.5, 1, 1.5, 2, 3, 5), so raising them moves meals, furniture and arms too, and with them the wealth that gates migration. T-1314 doubled the craft multipliers only and left the table.

## What to do

- Give crafts (`craft/*`) their own quality multipliers, for example ×0.5, 1, 2, 3, 4, 6, so a masterwork figurine is worth a barrel of wine on its own; keep the shared table for everything else.
- Measure with `test/perf/t1314_economy_probe.test.ts` before and after.

## Spec

- `docs/02-systems/12-workshops-and-professions.md` § Quality, `docs/02-systems/13-items-and-storage.md` § Value.

## Decision

2026-12-18, by the agent (the orchestrator left the numbers to it): crafts (`craft/*`: figurine, ring, amulet, mug, totem, crown) take their own column of 12's quality table, ×0.5, 1, 2, 3, 4, 6 (`CRAFT_QUALITY_VALUE_PERMILLE`); every other quality-bearing good keeps ×0.5, 1, 1.5, 2, 3, 5. A fine granite figurine is 24 ☼ (18 before), a masterwork 72 ☼ (60), about a barrel of drink (66–100 ☼). Poor and common are unchanged, so a learner's crafts are worth what they were; the steps above common are where skill shows. On the play-test's quality mixes the column adds about a quarter to a year's craft value (year 3 of three-years-p0-1 before: +31%; year 4: +24%), a few thousand ☼ of a 100,000–130,000 ☼ hall, so wealth-gated migration barely moves.

## Progress

- 2026-12-18: done. Probe `test/perf/t1314_economy_probe.test.ts` (with T-1333 on the same branch) on Actions, runs 50118956732 (three-years-p0-1) and 50118971276 (three-years-p0-3): wealth at the end of years 1–4 24,406 / 65,370 / 92,072 / 121,870 and 18,534 / 60,874 / 108,752 / 122,498 ☼ (T-1314's after-runs: 30,840 / 88,467 / 100,039 / 129,697 and 22,823 / 63,799 / 91,099 / 125,655); population 80 (the cap) in year 4 on both, as before. Crafts' value in year 4 39,939 and 49,032 ☼ (17,637 and 32,100): more crafts made, at higher tiers, and their worth is now sold to all three peoples (T-1333). The wealth stays in the T-1314 band. Tests: `test/unit/items/t1331-craft-quality-curve.test.ts`; `f17-craft-quality-and-stale-inputs`, `valuation.test.ts` and balance.md § Trade's worked example moved to the craft column.
