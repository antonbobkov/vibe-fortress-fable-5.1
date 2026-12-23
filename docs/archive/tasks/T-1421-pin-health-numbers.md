# T-1421 — Pin the health numbers: 17's table, healing, infection, treatment and the environment's damage

**Closed:** 2026-12-23, in 97bfa0ed4.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** M · **Status:** open

## Why

17's tuning table (28 rows) has no mirror test, and half its rows are named by no test at all. Pinned today: the wound thresholds (`LIGHT_MAX`, `SERIOUS_MAX`), `FRACTURE_PERCENT`, the bleed and pain tables, `HEAL_BASE_TICKS` (through `he_bandage`), the blood cut-offs (`he_bleed`), `INFECTION_PERMILLE`, `PRODUCTIVITY_FLOOR`, and the lost-leg and bedridden speeds. Not pinned:

1. **Consciousness and blood**: `PAIN_UNCONSCIOUS` 80, `BLOOD_REGEN_PER_TICK` 1, `CLOT_TICKS` and the light-wound clotting rule (by name).
2. **Healing**: `SUTURED_HEAL_PERCENT` 150, `UNTREATED_FRACTURE_PERCENT` 25 (`he_fracture` only needs the fracture to heal).
3. **Infection**: `INFECTION_DEATH_PERMILLE` 50; `INFECTION_CURE_DAYS` 3 and its halving with salve by name only.
4. **Treatment**: `TREAT_FAIL_PERMILLE` 200 and its `− skill × 10`; `TREAT_TICKS` 200, `BANDAGE_TICKS` 50, the `set_bone` ×1.5 and `diagnose` ÷2; `PAIN_DISCHARGE` 30; dressing halving burn pain; `DIAGNOSE_XP` 20.
5. **The environment**: `DROWN_DAMAGE` 8, `STARVE_PERCENT` 8, `TEMPERATURE_INJURY_DAMAGE` 5, clothing halving the heat and cold chance, magma at 2× torso hp, lightning at 0.6× hp (a literal), `FALL_DAMAGE_PER_LEVEL_SQ` 6 (`he_fall` checks only a fracture and no lost limb).
6. **Permanent effects**: the crutch's 75% speed.
7. **Hospitals**: the feed and water threshold 60 (`producer.ts`), `HOSPITAL_BEDS_PER`, `HOSPITAL_ALERT_DWARVES`, `HOSPITAL_DEFAULT_SUPPLIES` (by name), `HOSPITAL_SUPPLY_MAX` 999.

Also: the unconscious and death blood cut-offs floor `maxBlood × percent / 100` (the spec gives no rounding), and an infection rolls for a wound "older than one day" at exactly one day (`>=`).

## What to do

- Add 17 to the mirror tests (`HOSPITAL_DEFAULT_SUPPLIES` needs the "name n, …" cell parsed or a hand check).
- Unit tests at literal values for 1–6: a dwarf at pain 79 and 80; blood regained over 100 ticks; a sutured and an untreated fracture's heal time against `HEAL_BASE_TICKS`; infection death over many rolls; treatment failure at skill 0 and 10; a 3-level fall's damage (54); drowning per tick; a crutch user's speed.
- Write the rounding of the blood cut-offs and the `>=` of "older than one day" into 17.

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Bleeding, pain, consciousness, § Infection, § Patients and hospitals, § Tuning constants.

## Tests

As above; none should change a world hash.

## Decision

The code agrees with 17 at every number; the two roundings the spec left open are written into it from the code (no world hash moves):

- **Blood cut-offs**: `floor(maxBlood × percent / 100)` for both the unconscious and the death cut-off (§ Bleeding, pain, consciousness), with a worked figure.
- **Infection age**: a wound is rolled when `tick − createdTick ≥ TICKS_PER_DAY`, a full day old (§ Infection).
- **Patients fed and watered** from hunger or thirst 60 inclusive: "pass 60" became "reach 60" (§ Patients and hospitals).

Named for the tests: `bloodCutoff`, `fallDamage` (`tick.ts`), `treatmentTicks`, `treatFailPermille`, `PATIENT_NEED_LEVEL` (`producer.ts`), `CRUTCH_SPEED_FACTOR`, `ONE_LEG_SPEED_FACTOR` (`reader.ts`). Lightning's 0.6 is no longer a literal (`LIGHTNING_BURN_PERCENT`, already in the table).

## Progress

Done on t-pins-1222a: `test/unit/health/t1421-pin-health-numbers.test.ts` (17's table, 29 rows and `HOSPITAL_DEFAULT_SUPPLIES` by hand; pain 79/80, blood back 1 a health tick, the 40% cut-off at 597 blood, clotting at 149/150, heal times 6000 / 4000 sutured / 24000 unsplinted, infection death over 600 rolls, the one-day gate, treatment ticks and failure at skill 0/5/10/20, a 3-level fall's 54, drowning 8 a health tick, the crutch's 75%). Not pinned by a behaviour test: starvation, temperature, magma and the hospital alert counts beyond the mirror.

Gates: ci.yml 51284617898 green on dc9379b2c (e2e: 64 passed; full-year failed once on the trade offer and passed on the job's re-run). Sweep of master da86ead69: run 51274741427, paired with 51237477345, pass.
