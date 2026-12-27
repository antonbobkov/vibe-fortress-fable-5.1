/**
 * T-1421: 17's numbers pinned at their values. The tuning table against `health/constants.ts`, and
 * consciousness, blood, clotting, healing, infection, treatment, falls, drowning and the crutch
 * called at literal values, so a changed number fails here and not only in a long run.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Wound } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { HealthReader } from '@systems/health';
import * as K from '@systems/health/constants';
import { PATIENT_NEED_LEVEL, treatFailPermille, treatmentTicks } from '@systems/health/producer';
import { CRUTCH_SPEED_FACTOR, ONE_LEG_SPEED_FACTOR } from '@systems/health/reader';
import { bloodCutoff, fallDamage, handleDailyInfection, tickHealth } from '@systems/health/tick';
import { TestWorld } from '../../scenarios/test-world';
import { tuningConstants } from '../system-constants';

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function ctxOf(w: TestWorld, tick: number) {
  return { world: w.game.world, registry: w.game.registry, readers: w.game.world.readers,
    rng: w.game.world.rngFor('17'), tick, emit: () => {} } as never;
}

function wound(over: Partial<Wound>): Wound {
  return { type: 'bruise', severity: 'light', bleed: 0, pain: 0, healRemaining: 1_000_000, damage: 1, bandaged: false,
    sutured: false, splinted: false, cleaned: true, dressed: false, infected: false, infectedSince: 0, createdTick: 0, ...over };
}

/** A dwarf with Willpower 0 (pain is the wounds' sum) and no wounds. */
function patient(w: TestWorld, x = 20): EntityId {
  const id = w.spawnDwarf({ at: w.index(x, 20, Z) });
  w.game.world.entities.add(id, C.Attributes, { str: 50, agi: 50, tou: 50, end: 50, wil: 0, wit: 50, cha: 50 });
  for (const part of w.game.world.entities.get(id, C.Body)!.parts) part.wounds = [];
  return id;
}

describe('T-1421 17 § Tuning constants', () => {
  it('every number row of 17 § Tuning constants is the constant in health/constants.ts', () => {
    const rows = tuningConstants('02-systems/17-health-and-medicine.md');
    expect(rows.length).toBe(37); // T-1815 adds MEET_HALFWAY_TILES and HEALTH_TICKS; INFECTION_BEATEN_DAYS is the newest
    const values = K as unknown as Record<string, number>;
    for (const row of rows) expect([row.name, values[row.name]]).toEqual([row.name, row.value]);
  });

  it('HOSPITAL_DEFAULT_SUPPLIES is the row\'s "name n, …" cell', () => {
    const rows = tableCell('`HOSPITAL_DEFAULT_SUPPLIES`');
    expect(K.HOSPITAL_DEFAULT_SUPPLIES).toEqual(rows);
  });
});

/** The value cell of a 17 tuning row, a "name n, name n" list, as a record. */
function tableCell(name: string): Record<string, number> {
  const text = readFileSync(new URL('../../../docs/02-systems/17-health-and-medicine.md', import.meta.url), 'utf8');
  const line = text.split('\n').find((l) => l.startsWith(`| ${name} |`))!;
  const cell = line.split('|')[2]!.trim();
  return Object.fromEntries(cell.split(',').map((part) => {
    const [k, v] = part.trim().split(/\s+/);
    return [k!, Number(v)];
  }));
}

describe('T-1421 17 § Bleeding, pain, consciousness at literal values', () => {
  it('a dwarf at pain 79 is awake, at 80 unconscious', () => {
    const w = world('t1421-pain');
    const id = patient(w);
    const b = w.game.world.entities.get(id, C.Body)!;
    b.parts[0]!.wounds = [wound({ pain: 79 })];
    tickHealth(ctxOf(w, 100), new Set([id]), new Map());
    expect([b.pain, b.conscious]).toEqual([79, true]);
    b.parts[0]!.wounds = [wound({ pain: 80 })];
    tickHealth(ctxOf(w, 105), new Set([id]), new Map());
    expect([b.pain, b.conscious]).toEqual([80, false]);
  });

  it('blood comes back 1 a health tick: 100 in 100 ticks of 17', () => {
    const w = world('t1421-regen');
    const id = patient(w);
    const b = w.game.world.entities.get(id, C.Body)!;
    b.blood = b.maxBlood - 300;
    const wounded = new Set([id]);
    for (let i = 0; i < 100; i += 1) tickHealth(ctxOf(w, 100 + i * 5), wounded, new Map());
    expect(b.blood).toBe(b.maxBlood - 200);
  });

  it('the blood cut-offs are 40% and 20% of the most, rounded down', () => {
    expect(bloodCutoff(597, K.BLOOD_UNCONSCIOUS_PERCENT)).toBe(238);
    expect(bloodCutoff(597, K.BLOOD_DEATH_PERCENT)).toBe(119);
    const w = world('t1421-cutoff');
    const id = patient(w);
    const b = w.game.world.entities.get(id, C.Body)!;
    b.maxBlood = 597;
    b.blood = 237; // regains 1 to 238 this tick: the cut-off, awake
    tickHealth(ctxOf(w, 100), new Set([id]), new Map());
    expect([b.blood, b.conscious]).toEqual([238, true]);
    b.parts[0]!.wounds = [wound({ bleed: 1, severity: 'serious', createdTick: 100 })];
    tickHealth(ctxOf(w, 105), new Set([id]), new Map());
    expect([b.blood, b.conscious]).toEqual([237, false]);
  });

  it('a light wound bleeds for 149 ticks and stops at 150', () => {
    const w = world('t1421-clot');
    const id = patient(w);
    const b = w.game.world.entities.get(id, C.Body)!;
    const cut = wound({ type: 'cut', bleed: 1, createdTick: 1000 });
    b.parts[0]!.wounds = [cut];
    tickHealth(ctxOf(w, 1149), new Set([id]), new Map());
    expect(cut.bleed).toBe(1);
    tickHealth(ctxOf(w, 1150), new Set([id]), new Map());
    expect(cut.bleed).toBe(0);
    const serious = wound({ type: 'cut', severity: 'serious', bleed: 2, createdTick: 1000 });
    b.parts[0]!.wounds = [serious];
    tickHealth(ctxOf(w, 5000), new Set([id]), new Map());
    expect(serious.bleed).toBe(2);
  });
});

describe('T-1421 17 § Healing at literal values', () => {
  /** Health ticks until a wound of `HEAL_BASE_TICKS` heals. */
  function healTicks(over: Partial<Wound>): number {
    const w = world('t1421-heal');
    const id = patient(w);
    const b = w.game.world.entities.get(id, C.Body)!;
    b.parts[3]!.wounds = [wound({ healRemaining: K.HEAL_BASE_TICKS, createdTick: 0, ...over })];
    const wounded = new Set([id]);
    let n = 0;
    while (b.parts[3]!.wounds.length > 0 && n < 10_000) {
      n += 1;
      tickHealth(ctxOf(w, 100 + n * K.HEALTH_CADENCE), wounded, new Map());
    }
    return n * K.HEALTH_CADENCE;
  }

  it('a light wound heals in HEAL_BASE_TICKS; sutured in 2/3 of it (150%); an unsplinted fracture in 4× (25%)', () => {
    expect(healTicks({})).toBe(6000);
    expect(healTicks({ type: 'cut', sutured: true })).toBe(4000);
    expect(healTicks({ type: 'fracture', splinted: true })).toBe(6000);
    expect(healTicks({ type: 'fracture', splinted: false })).toBe(24000);
  });
});

describe('T-1421 17 § Infection at literal values', () => {
  it('an infected creature dies 50 times in 1000 a day: 600 rolled, 30 expected', () => {
    const w = world('t1421-infection-death');
    const entities = w.game.world.entities;
    const dwarf = w.game.registry.table('creatures').index('dwarf');
    const wounded = new Set<EntityId>();
    for (let i = 0; i < 600; i += 1) {
      const id = w.game.world.services.spawn.creature(dwarf, w.index(i % 60, 2 + Math.floor(i / 60), Z), 'fortress');
      entities.get(id, C.Body)!.parts[1]!.wounds = [wound({ type: 'cut', infected: true })];
      wounded.add(id);
    }
    let died = 0;
    const ctx = { ...(ctxOf(w, TICKS_PER_DAY * 10) as object),
      emit: (e: { type: string; cause?: string }) => { if (e.type === 'CreatureDied' && e.cause === 'infection') died += 1; } } as never;
    handleDailyInfection(ctx, w.game.world.rngFor('17'), wounded, new Map());
    // Binomial(600, 0.05): 30 ± 5.3. At 25 in 1000 about 15, at 100 about 60.
    expect(died).toBeGreaterThanOrEqual(18);
    expect(died).toBeLessThanOrEqual(44);
  });

  it('a wound is first rolled for infection at exactly one day old', () => {
    const w = world('t1421-infection-age');
    const id = patient(w);
    const b = w.game.world.entities.get(id, C.Body)!;
    // 200 days' rolls at 100 in 1000: the aged wound is infected in some, the fresh one in none.
    const fresh = wound({ type: 'cut', cleaned: false, createdTick: 1 });
    const aged = wound({ type: 'cut', cleaned: false, createdTick: 0 });
    let infected = 0;
    for (let i = 0; i < 200; i += 1) {
      fresh.infected = false;
      aged.infected = false;
      b.parts[1]!.wounds = [fresh, aged];
      handleDailyInfection(ctxOf(w, TICKS_PER_DAY), w.game.world.rngFor('17'), new Set([id]), new Map());
      if (fresh.infected) throw new Error('a wound a tick short of a day was rolled');
      if (aged.infected) infected += 1;
      if (!w.game.world.entities.alive(id)) break;
    }
    expect(infected).toBeGreaterThan(0);
  });
});

describe('T-1421 17 § Patients and hospitals at literal values', () => {
  it('treatment work: bandage 50, suture 200, set bone 300, diagnose 100 ticks', () => {
    expect(treatmentTicks('stop_bleeding')).toBe(50);
    expect(treatmentTicks('suture')).toBe(200);
    expect(treatmentTicks('clean_wound')).toBe(200);
    expect(treatmentTicks('dress_burn')).toBe(200);
    expect(treatmentTicks('wash_patient')).toBe(200);
    expect(treatmentTicks('set_bone')).toBe(300);
    expect(treatmentTicks('diagnose')).toBe(100);
  });

  it('a treatment fails 200 in 1000 at skill 0, 100 at 10, never from 20', () => {
    expect(treatFailPermille(0)).toBe(200);
    expect(treatFailPermille(5)).toBe(150);
    expect(treatFailPermille(10)).toBe(100);
    expect(treatFailPermille(20)).toBe(0);
    expect(treatFailPermille(25)).toBe(0);
  });

  it('a patient is fed and watered in bed from hunger or thirst 60', () => {
    expect(PATIENT_NEED_LEVEL).toBe(60);
  });
});

describe('T-1421 17 § Wound creation, § Permanent injuries at literal values', () => {
  it('a fall of 3 levels does 54', () => {
    expect(fallDamage(1)).toBe(6);
    expect(fallDamage(3)).toBe(54);
  });

  it('a creature under deep water takes 8 a health tick on the torso', () => {
    const w = world('t1421-drown');
    const id = patient(w);
    const tile = w.index(20, 20, Z);
    w.setFluid(tile, 7, 'water');
    const b = w.game.world.entities.get(id, C.Body)!;
    const torso = b.parts[1]!;
    const hp = torso.hp;
    tickHealth(ctxOf(w, 100), new Set([id]), new Map());
    expect(hp - torso.hp).toBe(8);
    tickHealth(ctxOf(w, 105), new Set([id]), new Map());
    expect(hp - torso.hp).toBe(16);
  });

  it('a one-legged dwarf walks at 50%, at 75% with a crutch', () => {
    expect(ONE_LEG_SPEED_FACTOR).toBe(0.5);
    expect(CRUTCH_SPEED_FACTOR).toBe(0.75);
    const w = world('t1421-crutch');
    const id = patient(w);
    const e = w.game.world.entities;
    e.get(id, C.Body)!.permanent.push('lost_left_leg');
    const health = w.readers.of<HealthReader>('17');
    expect(health.speedModifier(id)).toBe(50);
    const crutch = w.spawnItem(w.game.registry.table('items').index('crutch'), w.game.registry.table('materials').index('oak'), w.index(20, 20, Z));
    e.add(id, C.Equipment, { weapon: crutch, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
      clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
    expect(health.speedModifier(id)).toBe(75);
  });
});
