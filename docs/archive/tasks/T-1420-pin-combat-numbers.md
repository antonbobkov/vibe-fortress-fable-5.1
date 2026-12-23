# T-1420 — Pin the combat numbers: 16's table and the hit, parry, cooldown and training terms

**Closed:** 2026-12-23, in 97bfa0ed4.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** M · **Status:** open

## Why

16's tuning table (29 rows) has no mirror test, and its formulas are pinned unevenly. Numbers that agree with the spec but that no test would catch if they changed:

1. **Attack cooldown** `size × 3 + 10 − agi / 10`, at least `MIN_ATTACK_COOLDOWN` (`melee.ts`, `ranged.ts`): `combat.test.ts` recomputes the formula inside the test instead of calling the code; T-457 checks only ratios.
2. **Parry** `min(30, skill × 2)` (`melee.ts`): no test.
3. **Hit modifiers**: fleeing +10, deep water +20, the Agility `/4` term, the 5–95 clamp (base 50 and the sleeper +40 are pinned).
4. **War-trained animals**: +50% natural damage, +1 natural armour.
5. **A launcher used in melee**: damage 6, size 5, the hammer skill.
6. **Toughness** `min(10, tou / 10)` %: `cb_worked_examples` allows ±1, so only a larger change fails.
7. **Engagement timers**: `HARMLESS_FIGHT_TICKS` 600, `TARGET_LOSE_TICKS` 200 (tests use the names; the target is dropped after 199 elapsed ticks, `tick − since + 1 >= 200`).
8. **Kiting**: `RANGED_KITE_TRIGGER_DISTANCE` 2 (no test), `RANGED_KEEP_DISTANCE` 3 (by name).
9. **Flight**: `FLEE_BLOOD_PERCENT` 50 (the arena uses a species' 45), the strict `<`, `FLEE_EFFECT_TILES` 12.
10. **Projectiles**: `PROJECTILE_SPEED` 3; a bystander's half chance (the test is statistical and loose).
11. **Training**: `TRAIN_XP` 54 by name, 67 with a Warden not at all; `SPAR_TICKS` 300, `SPAR_INJURY_PERMILLE` 20 and its bruise of 2, `TRAIN_SHOTS` 5, the solo half.
12. **Equipment**: `SOLDIER_AMMO` 25, `REEQUIP_CHECK_DAYS` 3, `ARMOR_MIN_SPEED_PERCENT` 60 by name; the armour slow `weight / 4` and 1% per `armor_use` level not at all.
13. **Defaults**: `CREATURE_ATTRIBUTE_DEFAULT` 50, `CREATURE_BASE_SKILL` 2 only inside worked examples; `PERCEPTION_RADIUS` 14 and the more-than-two-levels rule; `THREAT_THROTTLE_TICKS` 50, `TRAIN_SHIFT_HOURS` 6 by name.
14. **Ammunition material**: wood 0.4, bone 0.5 are literals in `ranged.ts` (ironwood arrows count 0.4, not their sharpness); ranged damage is rounded before Toughness and again after.

## What to do

- Add 16 to the mirror tests (`tuningConstants('02-systems/16-combat.md')` against `combat/constants.ts`, after the dead copies of [T-NEW tuning constants that tune nothing](T-1416-tuning-constants-that-tune-nothing.md) are gone).
- Unit tests that call the code at literal values for 1–6 and 11–12 (cooldown of a size-60, Agility-50 dwarf; parry at skill 5 and 20; each hit modifier alone; the war animal and launcher terms; Toughness 30 and 100; armour slow at weight 40 and `armor_use` 0 and 10).
- Write the ammunition material rule into 16 § Ranged resolution or make it read the material's sharpness.

## Spec

- `docs/02-systems/16-combat.md` § Attack cooldown, § Melee resolution, § Ranged resolution, § Training, § Equipment, § Tuning constants.

## Tests

As above; none should change a world hash.

## Decision

The code agrees with 16 at every number; two rules the spec did not state are now written into it from the code (no world hash moves):

- **Ammunition material** (item 14): the code counts any wood 0.4 and any bone 0.5 whatever its sharpness (ironwood arrows as oak, giant bone as bone), a metal its `weaponMult`, another material its sharpness; the raw missile damage is rounded before Toughness and again after. Written into 16 § Ranged resolution as the rule. A weapon reads the material's sharpness instead (an ironwood club 0.6); unifying them would re-roll every hunter's and archer's timeline and wants its own sweep, for a small gain, so it is left as a trade-off.
- **`TARGET_LOSE_TICKS`** (item 7): counted inclusive, the first failed approach being its first tick, so a target is dropped 199 ticks after it. Written into § Targeting.

The formulas are now named functions the tests call: `attackCooldownTicks`, `parryChance`, `meleeHitChance`, `afterToughness`, `bloodBelowPercent`, `outOfPerception`, `targetLost`, `LAUNCHER_MELEE`, `WAR_TRAINED_*` (`melee.ts`), `bystanderChance` (`ranged.ts`), `sessionXp`, `SPAR_BRUISE_DAMAGE` (`training.ts`), `armorSpeedPercent` (`equipment.ts`).

## Progress

Done on t-pins-1222a: `test/unit/combat/t1420-pin-combat-numbers.test.ts` (16's table, 30 rows; items 1–6 and 9–14 at literal values, the cooldown and the launcher's blow also through `resolveMelee`).

Gates: ci.yml 51284617898 green on dc9379b2c (e2e: 64 passed; full-year failed once on the trade offer and passed on the job's re-run). Sweep of master da86ead69: run 51274741427, paired with 51237477345, pass.
