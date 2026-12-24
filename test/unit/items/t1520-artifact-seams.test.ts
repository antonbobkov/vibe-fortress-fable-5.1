/**
 * T-1520, 25 § Enchantments in combat, the kinds of an artifact: one test for each trait and quirk
 * kind at the seam that reads it, and a fight without artifacts that draws nothing more.
 *
 * Blows are resolved by hand with a fixed roll, as in `t472-enchants-in-combat.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import { C, type Equipment, type Needs, type Worker, type Wound } from '@core/components';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings/reader';
import { armorCovering, fireRanged, resolveMelee, resolveProjectileHit, weaponOf, type CombatReader, type SquadWithId } from '@systems/combat';
import { attackCooldownTicks, blockChance } from '@systems/combat/melee';
import { SPAR_TICKS, TRAIN_XP } from '@systems/combat/constants';
import type { HealthReader } from '@systems/health';
import type { ItemsSystem } from '@systems/items';
import { castAtTarget, castSupport, spellOfItem } from '@systems/magic/cast';
import type { MagicReader } from '@systems/magic';
import { runeGear } from '@systems/magic/rune';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;

type Kit = { weapon?: EntityId; shield?: EntityId; head?: EntityId; body?: EntityId };

function arena(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** An iron artifact of common quality in the open; `traits` and the rest as a road would design it. */
function art(w: TestWorld, type: string, traits: string[], more: Partial<ArtifactDesign> & { stone?: string } = {}): EntityId {
  const { stone, ...rest } = more;
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const id = core.layArtifact({ type, material: 'iron', traits, name: `Relic ${type} ${traits.join(' ')}`, ...rest }, 1, w.index(2, 2, Z), { road: 'vault' });
  if (stone !== undefined) w.game.world.entities.get(id, C.Item)!.stone = registry.table('materials').index(stone);
  return id;
}

/** Put the items on `id`: what it held or wore before is only taken off its slots. */
function wear(w: TestWorld, id: EntityId, kit: Kit): void {
  const ent = w.game.world.entities;
  const old = ent.get(id, C.Equipment);
  const eq: Equipment = {
    weapon: kit.weapon ?? 0, shield: kit.shield ?? 0,
    armor: { head: kit.head ?? 0, body: kit.body ?? 0, arms: 0, legs: 0, feet: 0 },
    clothing: old?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: old?.quiver ?? 0,
  };
  for (const item of Object.values(kit)) {
    w.game.world.services.items?.attachToCarrier(item, id);
    w.game.world.services.items?.setOwner(item, id);
  }
  ent.add(id, C.Equipment, eq);
}

function fixedRng(roll = 0): RngStream {
  return { int: (lo: number, hi: number) => (lo === 0 && hi === 99 ? roll : lo), chance: () => false } as unknown as RngStream;
}

function ctxOf(w: TestWorld, events: GameEvent[] = [], rng: RngStream = fixedRng(0)): TickContext {
  return { world: w.game.world, registry, rng, tick: w.tick, readers: w.readers, emit: (e: GameEvent) => { events.push(e); } } as unknown as TickContext;
}

function fighter(w: TestWorld, x = 30): EntityId {
  const id = w.spawnDwarf({ at: w.index(x, 30, Z), skills: { axe: 2 } });
  const ent = w.game.world.entities;
  ent.add(id, C.Attributes, { ...ent.get(id, C.Attributes)!, str: 50, agi: 50, tou: 50 });
  // No trait of personality to scale a thought.
  ent.add(id, C.Personality, { ...ent.get(id, C.Personality)!, traits: [0, 0, 0] });
  return id;
}

/** The damage of one blow on the torso of a bare `foe` with the item `make` gives. */
function blow(seed: string, make: (w: TestWorld) => EntityId, foe = 'gloam_warrior', faction = 'hostile:gloam'): number {
  const w = arena(seed);
  const dwarf = fighter(w);
  wear(w, dwarf, { weapon: make(w) });
  const target = w.spawnCreature(foe, w.index(31, 30, Z), faction);
  return resolveMelee(ctxOf(w), dwarf, target, new Map(), { forcedPart: 'torso' }).damage;
}

/** The new wound of a hit of 6 on the torso, and what it bleeds. */
function wounded(w: TestWorld, victim: EntityId, weaponId: EntityId): Wound {
  w.game.world.emit({ type: 'DamageDealt', defenderId: victim, part: 'torso', damageType: 'edge', amount: 6, attackerId: 0, weaponId });
  w.step(1);
  const wound = w.game.world.entities.get(victim, C.Body)!.parts.flatMap((p) => p.wounds)[0];
  return wound as Wound;
}

const plainAxe = (w: TestWorld): EntityId => w.spawnItem('axe', 'iron', w.index(2, 2, Z));

describe('T-1520 the weapon', () => {
  it('damage_percent: +50% on the raw blow; the larger of stone and trait, never the sum', () => {
    expect(blow('t1520-raw', plainAxe)).toBe(Math.round(22 * 0.95));
    expect(blow('t1520-old-edge', (w) => art(w, 'axe', ['old_edge']))).toBe(Math.round(22 * 1.5 * 0.95));
    expect(blow('t1520-old-edge-keen', (w) => {
      const id = art(w, 'axe', ['old_edge']);
      w.game.world.entities.get(id, C.Item)!.enchant = { id: registry.table('enchants').index('keen'), tier: 5 };
      return id;
    })).toBe(Math.round(22 * 1.5 * 0.95));
  });

  it('vs_kind_percent: +75% on the killer\'s kind and nothing on another; a launcher\'s flies with its missile', () => {
    const killer = (kind: string) => (w: TestWorld): EntityId => art(w, 'axe', ['killer'], { kind });
    expect(blow('t1520-kind', killer('gloam'))).toBe(Math.round(22 * 1.75 * 0.95));
    expect(blow('t1520-kind-none', killer('bat'))).toBe(Math.round(22 * 0.95));

    const w = arena('t1520-kind-bow');
    const dwarf = fighter(w);
    const bow = art(w, 'crossbow', ['killer'], { kind: 'gloam' });
    wear(w, dwarf, { weapon: bow });
    const foe = w.spawnCreature('gloam_warrior', w.index(36, 30, Z), 'hostile:gloam');
    w.game.world.services.items?.attachToCarrier(w.spawnItem('bolt', 'iron', w.index(30, 30, Z), 5), dwarf);
    expect(fireRanged(ctxOf(w), dwarf, foe, new Map())).toBe(true);
    const shots = w.game.world.entities.with(C.Projectile).map((id) => w.game.world.entities.get(id, C.Projectile)!);
    expect(shots.map((p) => p.launcherId)).toEqual([bow]);
    const def = weaponOf(w.game.world.entities, registry, dwarf)!.weaponDef;
    const hit = (launcherId?: EntityId): number => resolveProjectileHit(ctxOf(w), w.game.world.entities, registry, fixedRng(0), dwarf, foe, 20, 'pierce', def, { skipXp: true, launcherId });
    expect([hit(), hit(bow)]).toEqual([Math.round(20 * 0.95), Math.round(35 * 0.95)]);
  });

  it('size_delta: Light in the hand swings twelve ticks sooner, Heavy three ticks later', () => {
    const w = arena('t1520-size');
    const dwarf = fighter(w);
    const cooldown = (item: EntityId): number => {
      wear(w, dwarf, { weapon: item });
      const def = weaponOf(w.game.world.entities, registry, dwarf)!.weaponDef;
      return attackCooldownTicks(def.size, 50);
    };
    const plain = cooldown(w.spawnItem('great_axe', 'iron', w.index(2, 2, Z)));
    expect(cooldown(art(w, 'great_axe', ['light_in_hand']))).toBe(plain - 12);
    expect(cooldown(art(w, 'great_axe', ['killer'], { kind: 'bat', quirk: 'heavy' }))).toBe(plain + 3);
  });

  it('range: a far-reaching crossbow shoots six tiles further and no more', () => {
    const w = arena('t1520-range');
    const dwarf = fighter(w, 10);
    w.game.world.services.items?.attachToCarrier(w.spawnItem('bolt', 'iron', w.index(10, 30, Z), 5), dwarf);
    wear(w, dwarf, { weapon: w.spawnItem('crossbow', 'iron', w.index(2, 2, Z)) });
    const usual = weaponOf(w.game.world.entities, registry, dwarf)!.weaponDef.launcher!.range;
    const at = (d: number): EntityId => w.spawnCreature('gloam_warrior', w.index(10 + d, 30, Z), 'hostile:gloam');
    const [near, far] = [at(usual + 6), at(usual + 7)];
    expect(fireRanged(ctxOf(w), dwarf, near, new Map())).toBe(false);
    wear(w, dwarf, { weapon: art(w, 'crossbow', ['far_reaching']) });
    expect(weaponOf(w.game.world.entities, registry, dwarf)!.weaponDef.launcher!.range).toBe(usual + 6);
    expect(fireRanged(ctxOf(w), dwarf, far, new Map())).toBe(false);
    expect(fireRanged(ctxOf(w), dwarf, near, new Map())).toBe(true);
  });

  it('bleed_dealt_percent: a bloodletter\'s wound bleeds at twice the rate', () => {
    const bleed = (traits: string[] | null): number => {
      const w = arena('t1520-bleed-dealt');
      const foe = w.spawnCreature('gloam_warrior', w.index(31, 30, Z), 'hostile:gloam');
      return wounded(w, foe, traits === null ? plainAxe(w) : art(w, 'axe', traits)).bleed;
    };
    expect(bleed(null)).toBeGreaterThan(0);
    expect(bleed(['bloodletter'])).toBe(2 * bleed(null));
  });

  it('morale_kill_percent: a raider killed with a Dread-song costs its party twice, a dwarf killed with one steadies the killer\'s twice', () => {
    const run = (traits: string[] | null): { lost: number; gained: number } => {
      const w = arena('t1520-morale');
      w.build('hearth', w.index(40, 30, Z), 'granite');
      const dwarf = fighter(w, 60);
      const victim = fighter(w, 62);
      const rng = w.game.world.rngFor('t1520');
      const { partyId, pendingSpawns } = arriveParty(w.game.world as never, registry, rng, 'raid', 'gloam', 10, 'n', w.tick, 15, 2, false);
      for (const s of pendingSpawns) spawnHostileMember(w.game.world as never, registry, rng, s.partyId, s.species, s.role, s.tile, s.gearTier, s.isCaptain);
      w.step(1);
      const P = () => w.game.world.entities.get(partyId, C.Party)!;
      const weapon = (): EntityId => (traits === null ? w.spawnItem('mace', 'iron', w.index(2, 2, Z)) : art(w, 'mace', traits));
      wear(w, dwarf, { weapon: weapon() });
      P().morale = 60;
      const [raider, other] = P().members.filter((m) => w.game.world.entities.get(m, C.Hostile)?.role === 'warriors') as [EntityId, EntityId];
      const die = (id: EntityId, killerId: EntityId): void => {
        const c = w.game.world.entities.get(id, C.Creature)!;
        w.game.world.emit({ type: 'CreatureDied', id, cause: 'killed', killerId, faction: c.faction, species: c.species, tile: w.index(2, 2, Z), name: c.name });
        w.step(1);
      };
      die(raider, dwarf);
      const lost = 60 - P().morale!;
      wear(w, other, { weapon: weapon() });
      P().morale = 60;
      die(victim, other);
      return { lost, gained: P().morale! - 60 };
    };
    const [plain, song] = [run(null), run(['dread_song'])];
    expect(plain.lost).toBeGreaterThan(0);
    expect(plain.gained).toBeGreaterThan(0);
    expect(song).toEqual({ lost: 2 * plain.lost, gained: 2 * plain.gained });
  });

  it('train_xp_percent: a pair with an Old Master on one side learns twice as much, both of them', () => {
    const xp = (master: boolean): number[] => {
      const w = arena('t1520-train');
      const tiles = [0, 1, 2, 3].map((k) => w.index(10 + k, 10, Z));
      const zone = w.zone('barracks', tiles);
      const pair = [w.spawnDwarf({ at: tiles[0]!, ageYears: 25 }), w.spawnDwarf({ at: tiles[1]!, ageYears: 25 })];
      for (const id of pair) w.setSkill(id, 'dodge', 0, 0);
      const world = w.game.world;
      world.applyCommand({ type: 'CreateSquad', name: 'Drill' });
      const squad = w.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
      world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: pair });
      world.applyCommand({ type: 'SetSquadEquipment', squadId: squad.id, equipment: { weaponClass: 'any', armor: 'any', ranged: false } });
      world.applyCommand({ type: 'SetZoneSetting', zoneId: w.readers.of<BuildingsReader>('14').zonesOfType('barracks')[0] ?? zone, key: 'squad', value: squad.id });
      wear(w, pair[0]!, { weapon: master ? art(w, 'training_axe', ['old_master'], { material: 'oak' }) : w.spawnItem('training_axe', 'oak', w.index(2, 2, Z)) });
      world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'train' });
      w.until(() => w.events('TrainingSession').length > 0, SPAR_TICKS * 6);
      expect(w.events('TrainingSession')).toHaveLength(1);
      const dodge = registry.table('skills').index('dodge');
      return pair.map((id) => world.entities.get(id, C.Skills)!.xp[dodge]!);
    };
    expect(xp(false)).toEqual([TRAIN_XP, TRAIN_XP]);
    expect(xp(true)).toEqual([2 * TRAIN_XP, 2 * TRAIN_XP]);
  });
});

describe('T-1520 armor and shield', () => {
  it('armor: a stalwart piece has eight more', () => {
    const w = arena('t1520-armor');
    const foe = w.spawnCreature('gloam_captain', w.index(30, 30, Z), 'hostile:gloam');
    const armor = (piece: EntityId): number => {
      wear(w, foe, { body: piece });
      return armorCovering(w.game.world.entities, registry, foe, 'torso')[0]!.armor;
    };
    expect(armor(art(w, 'breastplate', ['stalwart']))).toBe(armor(w.spawnItem('breastplate', 'iron', w.index(2, 2, Z))) + 8);
  });

  it('bleed_taken_percent: a wound under a staunch piece bleeds at half the rate, elsewhere as ever', () => {
    const bleed = (type: string | null, slot: 'body' | 'head'): number => {
      const w = arena('t1520-bleed-taken');
      const dwarf = fighter(w);
      if (type !== null) wear(w, dwarf, { [slot]: art(w, type, slot === 'body' ? ['staunch'] : ['stalwart']) });
      // Bloodletter against staunch: twice, then half.
      return wounded(w, dwarf, art(w, 'axe', ['bloodletter'])).bleed;
    };
    expect(bleed('mail_shirt', 'body')).toBe(Math.floor(bleed(null, 'body') / 2));
    expect(bleed('helm', 'head')).toBe(bleed(null, 'body'));
  });

  it('block_missile: an arrow-turner blocks a missile at 80, a bolt of a spell and a blow at the usual chance', () => {
    const w = arena('t1520-block');
    const dwarf = fighter(w);
    const foe = w.spawnCreature('gloam_archer', w.index(36, 30, Z), 'hostile:gloam');
    const def = { skill: 'crossbow', size: 6 } as never;
    const usual = blockChance(false, 0);
    expect(usual).toBeLessThan(70);
    const blocked = (roll: number, missile: boolean): boolean => {
      const events: GameEvent[] = [];
      resolveProjectileHit(ctxOf(w, events), w.game.world.entities, registry, fixedRng(roll), foe, dwarf, 20, 'pierce', def, { skipXp: true, missile });
      return events.some((e) => e.type === 'AttackResolved' && e['outcome'] === 'blocked');
    };
    w.setSkill(dwarf, 'shield', 0, 0);
    wear(w, dwarf, { shield: w.spawnItem('shield', 'iron', w.index(2, 2, Z)) });
    expect([blocked(usual - 1, true), blocked(usual, true)]).toEqual([true, false]);
    wear(w, dwarf, { shield: art(w, 'shield', ['arrow_turner']) });
    expect([blocked(79, true), blocked(80, true), blocked(usual, false)]).toEqual([true, false, false]);
  });
});

describe('T-1520 needs, tools and the crutch', () => {
  it('need_percent: a dwarf with a thirsting blade in hand thirsts twice as fast, and is no hungrier', () => {
    const w = arena('t1520-thirst');
    const [plain, thirsty] = [fighter(w, 30), fighter(w, 40)];
    wear(w, plain, { weapon: plainAxe(w) });
    wear(w, thirsty, { weapon: art(w, 'axe', ['thirsting']) });
    for (const id of [plain, thirsty]) for (const n of ['hunger', 'thirst'] as const) w.setNeed(id, n, 0);
    w.until(() => (w.game.world.entities.get(plain, C.Needs)?.thirst ?? 0) > 0, 1_300);
    const [a, b] = [plain, thirsty].map((id) => w.game.world.entities.get(id, C.Needs)!) as [Needs, Needs];
    expect(a.thirst).toBeGreaterThan(0);
    expect(b.thirst).toBeCloseTo(2 * a.thirst, 6);
    expect(b.hunger).toBeLessThan(2 * Math.max(a.hunger, 0.1));
  });

  it('tool_percent: a rock-eager pick digs in half the time', () => {
    const ticks = (eager: boolean): number => {
      const w = arena('t1520-pick');
      const world = w.game.world;
      const dwarf = w.spawnDwarf({ at: w.index(12, 10, Z) });
      for (const name of registry.table('labors').ids()) w.setLabor(dwarf, name, name === 'mining');
      w.setSkill(dwarf, 'mining', 0);
      const pick = eager ? art(w, 'pick', ['rock_eager']) : w.spawnItem('pick', 'iron', w.index(12, 10, Z));
      world.services.items!.attachToCarrier(pick, dwarf);
      world.entities.add<Worker>(dwarf, C.Worker, { ...world.entities.get(dwarf, C.Worker)!, toolId: pick });
      const target = w.index(14, 10, Z);
      w.map.setKind(target, TileKind.Wall, registry.table('materials').index('granite'));
      w.step(2);
      expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [target], priority: 5 })).toEqual({ ok: true });
      let started = -1;
      w.until(() => {
        if (started < 0 && w.events('JobStarted').length > 0) started = w.tick;
        return w.events('JobCompleted').length > 0;
      }, 2_000);
      return w.tick - started;
    };
    expect(ticks(false)).toBe(90);
    expect(ticks(true)).toBe(45);
  });

  it('crutch_speed: a dwarf with one leg walks at 50%, 75% on a crutch, 100% on the good one', () => {
    const w = arena('t1520-crutch');
    const dwarf = fighter(w);
    const ent = w.game.world.entities;
    ent.add(dwarf, C.Body, { ...ent.get(dwarf, C.Body)!, permanent: ['lost_left_leg'] });
    const speed = (item: EntityId): number => {
      ent.add<Worker>(dwarf, C.Worker, { ...ent.get(dwarf, C.Worker)!, carrying: item });
      return w.readers.of<HealthReader>('17').speedModifier(dwarf);
    };
    const bare = speed(0);
    expect(speed(w.spawnItem('crutch', 'oak', w.index(2, 2, Z)))).toBeCloseTo(bare * 1.5, 9);
    expect(speed(art(w, 'crutch', ['good_crutch'], { material: 'oak' }))).toBeCloseTo(bare * 2, 9);
  });
});

describe('T-1520 rune and spells', () => {
  const staff = (w: TestWorld, stone: string, traits: string[]): EntityId => (traits.length > 0 ? art(w, 'staff', traits, { stone }) : (() => {
    const id = w.spawnItem('staff', 'iron', w.index(2, 2, Z));
    w.game.world.entities.get(id, C.Item)!.stone = registry.table('materials').index(stone);
    return id;
  })());
  const mage = (w: TestWorld, item: EntityId): EntityId => {
    const id = w.spawnDwarf({ at: w.index(30, 30, Z), skills: { runecraft: 10 } });
    w.game.world.entities.add(id, C.Rune, { current: 50_000 });
    wear(w, id, { weapon: item });
    return id;
  };

  it('rune_max: +25 while a deep well is held', () => {
    const w = arena('t1520-rune-max');
    const id = mage(w, staff(w, 'garnet', []));
    const usual = runeGear(w.game.world.entities, registry, id).maxBonus;
    wear(w, id, { weapon: staff(w, 'garnet', ['deep_well']) });
    expect(runeGear(w.game.world.entities, registry, id).maxBonus).toBe(usual + 25);
  });

  it('spell_cost and power_percent: a frugal staff casts for one rune less, a wild one a quarter stronger', () => {
    const w = arena('t1520-cost');
    const spell = (traits: string[]) => spellOfItem(w.game.world.entities, registry, staff(w, 'ruby', traits))!;
    const plain = spell([]);
    expect(spell(['frugal']).costMilli).toBe(plain.costMilli - 1_000);
    expect(spell(['frugal']).power).toBe(plain.power);
    expect(spell(['wild']).costMilli).toBe(plain.costMilli);
    expect(spell(['wild']).power).toBeCloseTo(plain.power * 1.25, 9);
    // Never under one rune: a bolt costs one already.
    expect(spellOfItem(w.game.world.entities, registry, staff(w, 'garnet', ['frugal']))!.costMilli).toBe(1_000);
    // The interface shows what the cast costs.
    const frugal = staff(w, 'ruby', ['frugal']);
    expect(w.readers.of<MagicReader>('25').spellOf(frugal)?.cost).toBe(plain.costMilli / 1_000 - 1);
  });

  it('cast_mishap: one cast in twenty of a wild staff is a loose wisp, paid for; a plain staff draws nothing', () => {
    const run = (stone: string, traits: string[], n: number): { wild: number; drew: boolean; w: TestWorld; spent: number; wisps: number } => {
      const w = arena(`t1520-wild-${stone}-${traits.length}`);
      const id = mage(w, staff(w, stone, traits));
      const foe = w.spawnCreature('gloam_warrior', w.index(34, 30, Z), 'hostile:gloam');
      const before = JSON.stringify(w.game.world.rngFor('25').state());
      const events: GameEvent[] = [];
      const host = { cooldownUntil: new Map<EntityId, number>(), isHostile: () => true, lineOfSight: () => true };
      const held = weaponOf(w.game.world.entities, registry, id);
      let spent = 0;
      for (let i = 0; i < n; i += 1) {
        w.game.world.entities.add(id, C.Rune, { current: 50_000 });
        w.game.world.entities.remove(id, C.Spellbound);
        const wild = events.filter((e) => e.type === 'Mishap').length;
        const cast = stone === 'garnet' ? castAtTarget(ctxOf(w, events), id, held, foe, host.cooldownUntil) : castSupport(ctxOf(w, events), id, held, foe, host);
        if (stone === 'garnet') expect(cast).toBe(events.filter((e) => e.type === 'Mishap').length > wild);
        if (events.filter((e) => e.type === 'Mishap').length > wild) spent = 50_000 - w.game.world.entities.get(id, C.Rune)!.current;
      }
      const mishaps = events.filter((e) => e.type === 'Mishap');
      for (const e of mishaps) expect(e).toEqual({ type: 'Mishap', id, kind: 'wild_cast' });
      return { wild: mishaps.length, drew: JSON.stringify(w.game.world.rngFor('25').state()) !== before, w, spent, wisps: events.filter((e) => e.type === 'WispAppeared').length };
    };
    const bolt = run('garnet', ['wild'], 200);
    expect(bolt.wild).toBeGreaterThan(2);
    expect(bolt.wild).toBeLessThan(25);
    expect(bolt.wisps).toBeGreaterThan(0);
    expect(bolt.spent).toBeGreaterThan(0);
    const wardStone = registry.table<{ id: string; stone?: string; kind?: string }>('spells').rows.find((s) => s?.kind === 'ward')!.stone!;
    const ward = run(wardStone, ['wild'], 200);
    expect(ward.wild).toBeGreaterThan(2);
    expect(ward.wild).toBeLessThan(25);
    expect([run('garnet', [], 20).drew, run(wardStone, [], 20).drew]).toEqual([false, false]);
  });
});

describe('T-1520 thoughts and the quirks', () => {
  /** What an hour in the cold gives the dwarf with this helm on. */
  const cold = (seed: string, helm: ((w: TestWorld) => EntityId) | null): number | undefined => {
    const w = arena(seed);
    const dwarf = fighter(w);
    if (helm !== null) wear(w, dwarf, { head: helm(w) });
    w.game.world.emit({ type: 'DwarfOutdoorsIn', id: dwarf, weather: 'cold_snap' });
    w.step(1);
    const row = registry.table('thoughts').index('bitter_cold');
    return w.game.world.entities.get(dwarf, C.Mood)!.thoughts.find((t) => t.thought === row)?.baseValue;
  };

  it('thought_block and thought_percent: a hearth-warm helm keeps the cold off, a cold one doubles it', () => {
    const plain = cold('t1520-cold', (w) => w.spawnItem('helm', 'iron', w.index(2, 2, Z)))!;
    expect(plain).toBeLessThan(0);
    expect(cold('t1520-cold', (w) => art(w, 'helm', ['hearth_warm']))).toBeUndefined();
    expect(cold('t1520-cold', (w) => art(w, 'helm', ['wide_brimmed'], { quirk: 'cold' }))).toBeCloseTo(2 * plain, 6);
  });

  it('bearer_thought: a goblin-forged mace in hand is a standing -2, gone when it is put down', () => {
    const w = arena('t1520-gloam');
    const dwarf = fighter(w);
    const row = registry.table('thoughts').index('carrying_gloam_thing');
    const carries = (): number | undefined => w.game.world.entities.get(dwarf, C.Mood)!.thoughts.find((t) => t.thought === row)?.baseValue;
    wear(w, dwarf, { weapon: art(w, 'mace', ['old_edge'], { quirk: 'gloam_forged' }) });
    w.step(1_201);
    expect(carries()).toBe(-2);
    wear(w, dwarf, { weapon: plainAxe(w) });
    w.step(1_201);
    expect(carries()).toBeUndefined();
  });

  it('first_touch_wound: a blade that bites cuts each new bearer once, and the dwarf minds it', () => {
    const w = arena('t1520-bites');
    const [first, second] = [fighter(w, 30), fighter(w, 40)];
    const blade = art(w, 'axe', ['old_edge'], { quirk: 'bites' });
    const bitten = registry.table('thoughts').index('bitten_by_blade');
    wear(w, first, { weapon: blade });
    w.until(() => w.events('ArtifactBit').length > 0, 1_300);
    w.step(1);
    const arm = w.game.world.entities.get(first, C.Body)!.parts.flatMap((p) => p.wounds);
    expect(arm).toHaveLength(1);
    expect(arm[0]).toMatchObject({ type: 'cut', severity: 'light' });
    expect(w.game.world.entities.get(first, C.Mood)!.thoughts.some((t) => t.thought === bitten)).toBe(true);
    expect(w.game.world.entities.get(blade, C.Item)!.art!.bitten).toEqual([first]);
    w.step(1_201);
    expect(w.events('ArtifactBit').map((e) => e['dwarfId'])).toEqual([first]);
    wear(w, first, {});
    wear(w, second, { weapon: blade });
    w.until(() => w.events('ArtifactBit').length > 1, 1_300);
    expect(w.events('ArtifactBit').map((e) => e['dwarfId'])).toEqual([first, second]);
  });

  it('art.kills counts the foes its bearer kills with it', () => {
    const w = arena('t1520-kills');
    const dwarf = fighter(w);
    const blade = art(w, 'axe', ['old_edge']);
    wear(w, dwarf, { weapon: blade });
    w.game.world.emit({ type: 'KillRecorded', killerId: dwarf, victimId: 1, hostile: true, hunted: false, killerName: '', killerSpecies: 0, victimName: '', victimSpecies: 0 });
    w.game.world.emit({ type: 'KillRecorded', killerId: dwarf, victimId: 2, hostile: false, hunted: true, killerName: '', killerSpecies: 0, victimName: '', victimSpecies: 0 });
    w.step(1);
    expect(w.game.world.entities.get(blade, C.Item)!.art!.kills).toBe(1);
  });
});

describe('T-1520 a fight without artifacts', () => {
  it('resolves alike and draws the same numbers with an artifact lying in the world as with none', () => {
    const fight = (lay: boolean): string => {
      const w = arena('t1520-plain-fight');
      const dwarf = fighter(w);
      wear(w, dwarf, { weapon: plainAxe(w), shield: w.spawnItem('shield', 'iron', w.index(2, 2, Z)), body: w.spawnItem('mail_shirt', 'iron', w.index(2, 2, Z)) });
      const foe = w.spawnCreature('gloam_warrior', w.index(31, 30, Z), 'hostile:gloam');
      wear(w, foe, { weapon: w.spawnItem('short_sword', 'iron', w.index(2, 2, Z)) });
      // Laid last, and out of the world's own streams: only the seams could tell the two apart.
      if (lay) art(w, 'axe', ['old_edge', 'bloodletter'], { quirk: 'bites' });
      const rng = w.game.world.rngFor('16');
      const events: GameEvent[] = [];
      const ctx = ctxOf(w, events, rng);
      for (let i = 0; i < 60; i += 1) {
        resolveMelee(ctx, dwarf, foe, new Map());
        resolveMelee(ctx, foe, dwarf, new Map());
      }
      return JSON.stringify([events, rng.state(), w.game.world.rngFor('25').state()]);
    };
    expect(fight(true)).toBe(fight(false));
  });
});
