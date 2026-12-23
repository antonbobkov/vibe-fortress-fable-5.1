# T-1416 — Tuning constants that tune nothing: dead copies, literals in their place, and a cavern respawn at 24 tiles for 25

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor (one value differs; the rest is a trap for the next tuner) · **Size:** S · **Status:** open

## Why

Every tuning row of the spec has a constant of its name with its value, and the mirror tests check that. But for these the constant the table names is not the one the game reads, so a tuner who changes the row and the constant changes nothing (and a mirror test stays green):

| Spec row | The constant named | What the game reads |
|---|---|---|
| 08 `SPAWN_MIN_DISTANCE` 25, which 18 § Cavern monsters uses for a respawn | `animals/constants.ts` | `caverns.ts` respawn: a literal, `Math.max(dx, dy, dz) < 24` excludes, so the minimum is **24**, not 25 |
| 17 `BLOOD_PER_SIZE` 10 | `health/constants.ts` (unused) | a local `const BLOOD_PER_SIZE = 10` in `src/core/spawn.ts` |
| 16 `HOSTILE_SKILL_PER_TIER` 2 | `combat/constants.ts` (unused) | `threats/constants.ts`'s copy, in `threats/gear.ts` |
| 16 `FRACTURE_PERCENT` 30 | `combat/constants.ts` (unused) | `health/constants.ts`'s copy, in `health/wounds.ts` |
| 16 `FLEE_BLOOD_PERCENT` 50, 10 `THREAT_RADIUS` 8 | one copy each in two systems | both read; they agree today, and nothing keeps them so |
| 18 `WARNING_DAYS` 1 | `threats/constants.ts` | the content row's `warningDays`; the constant is read only on a branch whose result is discarded |
| 09 `HUNT_GIVE_UP_TICKS` 300 | `foraging/constants.ts` (unused) | a literal `300` in `jobs/steps.ts` ([T-NEW hunt give-up](T-1406-hunt-give-up-out-of-sight.md)) |
| 02 `EMBARK_MARKUP_PERCENT` 20 | `embark/constants.ts` (unused) | prices authored by hand ([T-NEW embark prices](T-1412-embark-prices-off-markup-rule.md)) |
| 15 `NEED_WEIGHT` 40 | none | the standing need thoughts' literals in `morale/standing.ts` (hungry, thirsty and tired: −1 per 5 points over the want, capped at 10, 10 and 8; the four others −1 per 10) carry the weight; 15 § Mood's formula never names `NEED_WEIGHT` |

And literal copies of other systems' constants in combat: the wild flee time `stateUntil: tick + 200` (08's `FLEE_TICKS`), the chained war animal's `> 8` (08's `WAR_ANIMAL_RADIUS`), melee deep water `>= 4` (04's `FLUID_DEEP_LEVEL`), and `link_mechanism`'s `baseTicks` 150 in `jobTypes` beside 14's `LINK_WORK_TICKS`.

## What to do

- Make the cavern respawn read `SPAWN_MIN_DISTANCE` (`< SPAWN_MIN_DISTANCE` excludes): 25.
- Delete the dead copies and import the one constant (the owning system's, as the spec row says "defined in …").
- `WARNING_DAYS`: drop the row (the schedule rows own the warning) or make it the default the code uses for a row of 0.
- `NEED_WEIGHT`: replace the row with the standing need thoughts' divisors and caps as rows of 15 (they are numbers a player feels), or derive the literals from it.
- Replace the literal copies with the constants.

None of this changes a value except the respawn distance.

## Spec

- `docs/02-systems/08-animals-and-domestication.md`, `15-happiness-and-morale.md`, `16-combat.md`, `17-health-and-medicine.md`, `18-threats-monsters-and-raids.md` § Tuning constants.

## Tests

A unit test: no cavern monster respawns closer than 25 tiles (Chebyshev, levels counted) to a dwarf, and one can at 25. A check (in `system-constants.ts` or lint) that a tuning row's name is exported by exactly one constants file (today `DRINK_TICKS` is two constants: 10's errand, 40, and 25's vial, 30; rename the vial's first).

## Decision

- Cavern respawn reads `SPAWN_MIN_DISTANCE` (`farFromDwarves` in `threats/caverns.ts`): 25, the one value that changes.
- One value per row: `HOSTILE_SKILL_PER_TIER` and `FRACTURE_PERCENT` are combat's (16), their threats and health copies gone; `FLEE_BLOOD_PERCENT` is combat's and 08 re-exports it; `THREAT_RADIUS` is the dwarves' (10) and combat re-exports it; `BLOOD_PER_SIZE` lives in `core/spawn.ts`, where the body is made (core may not import a system), and health re-exports it; core's path constants re-export `FLUID_MAX_LEVEL`.
- `WARNING_DAYS` is the lead the game uses: a schedule row's `warningDays` says only whether its kind is warned (raids and sieges).
- `NEED_WEIGHT` is dropped: the standing need thoughts' rows in `personality-and-thoughts.md` ("−(hunger − 50) / 5, min −10") are the weights, and `standing.ts` now reads them from the thought table instead of copying them.
- Literals replaced: `FLEE_TICKS`, `WAR_ANIMAL_RADIUS`, `FLUID_DEEP_LEVEL` in combat, `HUNT_GIVE_UP_TICKS` in the hunt step; `link_mechanism`'s jobs.md time reads `LINK_WORK_TICKS`.
- The vial's `DRINK_TICKS` is renamed `VIAL_DRINK_TICKS` (25), and a test fails when a tuning row's name is given a value by two constants files.
