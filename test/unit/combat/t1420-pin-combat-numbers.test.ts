/**
 * T-1420: 16's numbers pinned at their values. The tuning table against `combat/constants.ts`, and
 * the hit, parry, cooldown, Toughness, training and armour terms called at literal values, so a
 * changed number fails here and not only in a long run.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import * as K from '@systems/combat/constants';
import { armorSpeedPercent } from '@systems/combat/equipment';
import {
  afterToughness,
  attackCooldownTicks,
  bloodBelowPercent,
  getAttribute,
  getSkill,
  LAUNCHER_MELEE,
  meleeHitChance,
  outOfPerception,
  parryChance,
  resolveMelee,
  targetLost,
  WAR_TRAINED_ARMOR,
  WAR_TRAINED_DAMAGE_MULT,
  type MeleeHitTerms,
} from '@systems/combat/melee';
import { bystanderChance, getAmmoMaterialMult } from '@systems/combat/ranged';
import { sessionXp, SPAR_BRUISE_DAMAGE } from '@systems/combat/training';
import { TestWorld } from '../../scenarios/test-world';
import { tuningConstants } from '../system-constants';

const even: MeleeHitTerms = { skill: 0, dodge: 0, agiAttacker: 50, agiDefender: 50, helpless: false, fleeing: false, deepWater: false, bonus: 0 };

describe('T-1420 16 § Tuning constants', () => {
  it('every number row of 16 § Tuning constants is the constant in combat/constants.ts', () => {
    const rows = tuningConstants('02-systems/16-combat.md');
    expect(rows.length).toBe(91); // T-1969 adds CALLED_BACK_TICKS and CALLED_POST_TILES; T-1948 adds four CARRY_IN_*; T-1923 adds INSIDE_STAY_TICKS; T-1916 adds six BEAST_* and T-1918 GATHER_MIN and the two GATHER_* of the way in; T-1902 adds three GATHER_*; T-1858 adds HEARTH_COMRADE_STEPS and T-1859 FINISH_TILES; T-1836 adds the six STAIR_*; T-1842 adds TOOLS_KEPT_MIN; T-1833 adds STATION_FOE_TILES; T-1825 adds INSIDE_TILES, INSIDE_LOOK_TICKS, NOISE_TILES, TRAIN_IDLE_HOURS and OWN_WEAPON_LEVELS; T-1815 adds CALLED_FROM_POST_TICKS; T-1784 adds DRILL_COMRADE_TILES; T-1716 adds the two RAID_*; T-1696 adds the four COMRADE_*; T-1678 adds GO_ROUND_STEPS; T-1630 adds STRIKERS_PER_TILE, T-1660 RESCUE_TILES and ATTACKER_TILES; closing up adds CLOSE_UP_STEPS; T-1607 adds GUEST_HOLD_TICKS; T-1603 adds STAND_BY_TILES; T-1597 adds AMMO_SUPPLIED, T-1599 MUSTER_WAIT_TICKS; T-1593 adds the two COVER_*; T-1568 the five CHARGE_*
    const values = K as unknown as Record<string, number>;
    for (const row of rows) expect([row.name, values[row.name]]).toEqual([row.name, row.value]);
  });
});

describe('T-1420 16 § Attack cooldown, § Melee resolution at literal values', () => {
  it('cooldown: size × 3 + 10 − Agility / 10, rounded down, at least 12', () => {
    expect(attackCooldownTicks(3, 50)).toBe(14); // a dagger
    expect(attackCooldownTicks(6, 50)).toBe(23); // a battle axe
    expect(attackCooldownTicks(6, 45)).toBe(23); // 23.5, rounded down
    expect(attackCooldownTicks(3, 100)).toBe(12); // 9, the floor
    expect(attackCooldownTicks(1, 0)).toBe(13);
  });

  it('parry: min(30, skill × 2)', () => {
    expect(parryChance(0)).toBe(0);
    expect(parryChance(5)).toBe(10);
    expect(parryChance(14)).toBe(28);
    expect(parryChance(15)).toBe(30);
    expect(parryChance(20)).toBe(30);
  });

  it('hit: base 50, skill × 3, Agility / 4, +40 helpless, +10 fleeing, +20 deep water, clamped 5..95', () => {
    expect(meleeHitChance(even)).toBe(50);
    expect(meleeHitChance({ ...even, skill: 2 })).toBe(56);
    expect(meleeHitChance({ ...even, dodge: 2 })).toBe(44);
    expect(meleeHitChance({ ...even, agiAttacker: 54 })).toBe(51);
    expect(meleeHitChance({ ...even, agiAttacker: 53 })).toBe(50);
    expect(meleeHitChance({ ...even, agiAttacker: 46 })).toBe(49);
    expect(meleeHitChance({ ...even, agiAttacker: 47 })).toBe(49); // −0.75 rounds down
    expect(meleeHitChance({ ...even, helpless: true })).toBe(90);
    expect(meleeHitChance({ ...even, fleeing: true })).toBe(60);
    expect(meleeHitChance({ ...even, deepWater: true })).toBe(70);
    expect(meleeHitChance({ ...even, bonus: 7 })).toBe(57);
    expect(meleeHitChance({ ...even, skill: 20 })).toBe(95);
    expect(meleeHitChance({ ...even, dodge: 20 })).toBe(5);
    expect(meleeHitChance({ ...even, helpless: true, fleeing: true, deepWater: true })).toBe(95);
  });

  it('Toughness takes min(10, Toughness / 10) percent off, rounded', () => {
    expect(afterToughness(100, 0)).toBe(100);
    expect(afterToughness(100, 30)).toBe(97);
    expect(afterToughness(100, 100)).toBe(90);
    expect(afterToughness(100, 200)).toBe(90);
    expect(afterToughness(10, 50)).toBe(10); // 9.5 rounds up
    expect(afterToughness(20, 50)).toBe(19);
  });

  it('war-trained animals strike 50% harder and wear 1 more natural armour; a launcher clubs for 6, size 5, hammer', () => {
    expect(WAR_TRAINED_DAMAGE_MULT).toBe(1.5);
    expect(WAR_TRAINED_ARMOR).toBe(1);
    expect(LAUNCHER_MELEE).toEqual({ damage: 6, size: 5, skill: 'hammer' });
  });

  it('a creature with no Attributes or Skills reads 50 and skill 2', () => {
    const w = new TestWorld({ seed: 't1420-defaults', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const wolf = w.spawnCreature('wolf', w.index(20, 20, Z), 'wild');
    const e = w.game.world.entities;
    expect(e.has(wolf, C.Attributes)).toBe(false);
    expect(getAttribute(e, wolf, 'agi')).toBe(50);
    expect(e.has(wolf, C.Skills)).toBe(false);
    expect(getSkill(e, w.game.registry, wolf, 'dodge')).toBe(2);
  });

  it('a blow sets the cooldown the formula gives; a crossbow in melee clubs for 6 at size 5', () => {
    const w = new TestWorld({ seed: 't1420-blow', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const game = w.game;
    const e = game.world.entities;
    const at = (x: number): number => w.index(x, 20, Z);
    const attacker = w.spawnDwarf({ at: at(20) });
    const defender = w.spawnDwarf({ at: at(21) });
    const flat = { str: 50, agi: 50, tou: 0, end: 50, wil: 50, wit: 50, cha: 50 };
    e.add(attacker, C.Attributes, flat);
    e.add(defender, C.Attributes, flat);
    const items = game.registry.table('items');
    const iron = game.registry.table('materials').index('iron');
    const arm = (id: EntityId, type: string): void => {
      const weapon = w.spawnItem(items.index(type), iron, at(20));
      e.add(id, C.Equipment, { weapon, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
        clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
    };
    const ctx = (tick: number) => ({ world: game.world, registry: game.registry, readers: game.world.readers,
      rng: game.world.rngFor('16'), tick, emit: () => {} }) as never;

    arm(attacker, 'dagger');
    e.add(defender, C.Equipment, { weapon: 0, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
      clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
    const cooldowns = new Map<EntityId, number>();
    resolveMelee(ctx(1000), attacker, defender, cooldowns, { skipXp: true });
    expect(cooldowns.get(attacker)).toBe(1000 + 14);

    arm(attacker, 'crossbow');
    let damage = -1;
    for (let i = 0; i < 200 && damage < 0; i += 1) {
      const res = resolveMelee(ctx(2000 + i), attacker, defender, cooldowns, { skipXp: true, forcedPart: 'torso', overrideSkill: 20 });
      expect(cooldowns.get(attacker)).toBe(2000 + i + 20); // 5 × 3 + 10 − 5
      if (res.outcome === 'hit') {
        expect(res.damageType).toBe('blunt');
        damage = res.damage;
      }
    }
    expect(damage).toBe(6); // 6 × (50 + 50) / 100, no armour, Toughness 0
  });
});

describe('T-1420 16 § Targeting, § Fleeing, § Ranged resolution at literal values', () => {
  it('a target is dropped on the 200th unreachable tick, counting the first', () => {
    expect(targetLost(1198, 1000)).toBe(false); // 199 ticks
    expect(targetLost(1199, 1000)).toBe(true); // 200 ticks
  });

  it('perception: 14 tiles and two levels', () => {
    expect(outOfPerception(14, 3, 2)).toBe(false);
    expect(outOfPerception(15, 0, 0)).toBe(true);
    expect(outOfPerception(0, 0, 3)).toBe(true);
  });

  it('flight: strictly below 50% of blood', () => {
    expect(bloodBelowPercent(50, 100, K.FLEE_BLOOD_PERCENT)).toBe(false);
    expect(bloodBelowPercent(49, 100, K.FLEE_BLOOD_PERCENT)).toBe(true);
    expect(bloodBelowPercent(300, 600, 50)).toBe(false);
  });

  it('a bystander on the path is hit at half the chance, rounded down', () => {
    expect(bystanderChance(61)).toBe(30);
    expect(bystanderChance(95)).toBe(47);
    expect(bystanderChance(3)).toBe(1);
  });

  it('ammunition: a metal its weaponMult, any wood 0.4 and any bone 0.5 (ironwood too), obsidian its sharpness', () => {
    const w = new TestWorld({ seed: 't1420-ammo', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const reg = w.game.registry;
    const m = (id: string): number => getAmmoMaterialMult(reg, reg.table('materials').index(id));
    expect(m('oak')).toBe(0.4);
    expect(m('ironwood')).toBe(0.4);
    expect(m('bone')).toBe(0.5);
    expect(m('giant_bone')).toBe(0.5);
    expect(m('obsidian')).toBe(0.7);
    expect(m('iron')).toBe(1);
    expect(m('steel')).toBe(1.25);
  });
});

describe('T-1420 16 § Training, § Equipment at literal values', () => {
  it('a session grants 54, 67 under a Warden; a solo drill half, rounded down', () => {
    expect(sessionXp(false)).toBe(54);
    expect(sessionXp(true)).toBe(67);
    expect(sessionXp(false, true)).toBe(27);
    expect(sessionXp(true, true)).toBe(33);
    expect(SPAR_BRUISE_DAMAGE).toBe(2);
  });

  it('armour slows by weight / 4 percent, 1% back per armor_use level, at least 60%', () => {
    expect(armorSpeedPercent(0, 0)).toBe(100);
    expect(armorSpeedPercent(40, 0)).toBe(90);
    expect(armorSpeedPercent(43, 0)).toBe(90); // 10.75, rounded down
    expect(armorSpeedPercent(40, 4)).toBe(94);
    expect(armorSpeedPercent(40, 10)).toBe(100);
    expect(armorSpeedPercent(40, 20)).toBe(100);
    expect(armorSpeedPercent(200, 0)).toBe(60);
    expect(armorSpeedPercent(200, 5)).toBe(60);
  });
});
