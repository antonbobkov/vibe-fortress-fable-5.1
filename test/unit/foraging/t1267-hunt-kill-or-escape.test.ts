/**
 * Play-test 18 (T-1267, T-1271): at Boarkeep the log said "Brida Brightmark has brought down an elk"
 * and "… a mammoth", and no meat ever appeared. A wounded elk had fled off the map, and 11's hunt step
 * counted any quarry no longer alive as a kill. Now only a death is a kill (09 § Hunting); a quarry gone
 * without one got away. A corpse too big to carry (`CARRY_MAX_SIZE`) is butchered where it lies at
 * `FIELD_BUTCHER_PERCENT`. And the wild yaks of a frostmarrow tundra can be marked for hunting.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { butcherYields, CARRY_MAX_SIZE, FIELD_BUTCHER_PERCENT, fieldYields } from '@systems/foraging';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { AnnouncementLog } from '@ui/announcements';
import { strings } from '../ui/ui-fixture';

const Z = 32;

/** A hunter with a crossbow and twenty bolts at (21, 20), and one wild `species` at (25, 20). */
function huntWorld(seed: string, species: string): { w: TestWorld; hunter: EntityId; quarry: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const hunter = w.spawnDwarf({ at: w.index(21, 20, Z), skills: { crossbow: 10, hunting: 5, butchery: 5 } });
  const items = w.game.registry.table('items');
  const iron = w.game.registry.table('materials').index('iron');
  const crossbow = w.spawnItem(items.index('crossbow'), iron, w.index(21, 20, Z));
  const bolts = w.spawnItem(items.index('bolt'), iron, w.index(21, 20, Z), 20);
  ent.add(hunter, C.Equipment, { weapon: crossbow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: bolts });
  const quarry = w.spawnCreature(species, w.index(25, 20, Z), 'wild');
  return { w, hunter, quarry };
}

/** The hunter's hunting skill as one number: its level and the experience into it. */
function huntingXp(w: TestWorld, hunter: EntityId): number {
  const skills = w.game.world.entities.get(hunter, C.Skills)!;
  const i = w.game.registry.table('skills').index('hunting');
  return (skills.level[i] ?? 0) * 100_000 + (skills.xp[i] ?? 0);
}

describe('a quarry caught in a cage trap', () => {
  const cage = (w: TestWorld, quarry: EntityId): void => {
    const at = w.index(50, 50, Z);
    w.build('cage_trap', at, 'iron');
    w.game.world.services.movement?.teleport(quarry, at);
    w.until(() => w.events('CreatureCaged').length > 0, 10);
    w.step(20);
  };

  it('is hunted no more, by whoever was after it or by nobody yet', () => {
    const begun = huntWorld('wider-caged-quarry', 'deer');
    begun.w.until((v) => v.events('HuntStarted').length > 0, TICKS_PER_DAY);
    cage(begun.w, begun.quarry);
    expect(begun.w.readers.of<JobsReader>('11').byKey(`hunt:${begun.quarry}`)).toBeUndefined();
    const waiting = huntWorld('wider-caged-quarry-2', 'deer');
    waiting.w.game.world.entities.destroy(waiting.hunter);
    waiting.w.until(() => waiting.w.readers.of<JobsReader>('11').byKey(`hunt:${waiting.quarry}`) !== undefined, 200);
    cage(waiting.w, waiting.quarry);
    expect(waiting.w.readers.of<JobsReader>('11').byKey(`hunt:${waiting.quarry}`)).toBeUndefined();
  });
});

describe('T-1267 a hunt is a kill only when its quarry dies', () => {
  it('a quarry that leaves the map is no kill: no HuntKill, no experience, and the hunt ends saying it got away', () => {
    const { w, hunter, quarry } = huntWorld('t1267-escape', 'deer');
    const deer = w.game.world.entities.get(quarry, C.Creature)!.species;
    w.until((v) => v.events('HuntStarted').length > 0, TICKS_PER_DAY);
    expect(w.events('HuntStarted')[0]).toMatchObject({ hunterId: hunter, targetId: quarry });
    // 08's despawn of an animal that reached the map's edge: `AnimalLeft`, and the entity is gone.
    w.game.world.emit({ type: 'AnimalLeft', id: quarry, species: 'deer' });
    w.game.world.entities.destroy(quarry);
    const xp = huntingXp(w, hunter);
    w.step(CARRY_MAX_SIZE);
    expect(w.events('HuntKill')).toEqual([]);
    expect(huntingXp(w, hunter)).toBe(xp);
    expect(w.events('HuntAbandoned')).toEqual([expect.objectContaining({ hunterId: hunter, targetId: quarry, reason: 'escaped', species: deer })]);
    expect(w.readers.of<JobsReader>('11').forWorker(hunter)?.type).not.toBe(w.game.registry.table('jobTypes').index('hunt'));
    expect(w.game.world.entities.with(C.Corpse)).toEqual([]);
    expect(strings.get('announce.hunt_escaped', { species: 'elk', hunter: 'Brida Brightmark' })).toBe('The elk got away from Brida Brightmark.');
  });

  it('a quarry that dies is a kill, as before', () => {
    const { w, hunter, quarry } = huntWorld('t1267-kill', 'deer');
    w.until((v) => v.events('HuntStarted').length > 0, TICKS_PER_DAY);
    const hp = w.game.world.entities.get(quarry, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: quarry, attackerId: hunter, part: 'torso', damageType: 'pierce', amount: hp * 2 });
    w.until((v) => v.events('HuntKill').length > 0, 50);
    expect(w.events('HuntKill')).toEqual([expect.objectContaining({ hunterId: hunter, targetId: quarry })]);
    expect(w.events('HuntAbandoned')).toEqual([]);
  });

  it('one struck dead on its last step off the map is a kill, and did not get away (T-1793)', () => {
    const { w, hunter, quarry } = huntWorld('t1793-edge', 'fox');
    w.until((v) => v.events('HuntStarted').length > 0, TICKS_PER_DAY);
    w.game.world.emit({ type: 'DamageDealt', defenderId: quarry, attackerId: hunter, part: 'torso', damageType: 'pierce', amount: w.game.world.entities.get(quarry, C.Body)!.parts[1]!.maxHp * 2 });
    // Its death is out at the end of this tick and read at the end of the next: in between 08 takes it off the map.
    w.until(() => w.game.world.entities.get(quarry, C.Body)!.parts[1]!.hp <= 0, 3);
    w.game.world.entities.destroy(quarry);
    w.until((v) => v.events('HuntKill').length > 0, 50);
    expect(w.events('HuntKill')).toEqual([expect.objectContaining({ hunterId: hunter, targetId: quarry })]);
    expect(w.events('HuntAbandoned')).toEqual([]);
  });

  it('a deer hunted is one line in the log (T-1793)', () => {
    const { w } = huntWorld('t1793-lines', 'deer');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.game.world.listeners.add((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
    w.until((v) => v.events('HuntKill').length > 0, 3 * TICKS_PER_DAY);
    w.step(5);
    expect(log.lines.map((l) => l.text).filter((t) => t.includes('deer'))).toEqual([expect.stringMatching(/ has brought down a deer\.$/)]);
  });

  it('a kill that a hauler has in his arms already stays with him, though he walks over the hunter\'s tile (review of daily life)', () => {
    const { w, hunter, quarry } = huntWorld('t1267-arms', 'deer');
    const ent = w.game.world.entities;
    w.until((v) => v.events('HuntStarted').length > 0, TICKS_PER_DAY);
    w.game.world.emit({ type: 'DamageDealt', defenderId: quarry, attackerId: hunter, part: 'torso', damageType: 'pierce', amount: ent.get(quarry, C.Body)!.parts[1]!.maxHp * 2 });
    w.until(() => ent.with(C.Corpse).length > 0, 50);
    const corpse = ent.with(C.Corpse)[0]!;
    const hauler = w.spawnDwarf({ at: w.movement.tileOf(hunter) });
    w.game.world.services.items!.attachToCarrier(corpse, hauler);
    ent.add(hauler, C.Worker, { ...ent.get(hauler, C.Worker)!, carrying: corpse });
    for (let k = 0; k < 20; k += 1) { w.movement.teleport(hauler, w.movement.tileOf(hunter)); w.step(1); expect(ent.get(hunter, C.Worker)!.carrying).toBe(0); }
    expect(ent.get(corpse, C.Item)!.carriedBy).toBe(hauler);
  });

  it('a mammoth, too big to carry, is butchered where it fell at FIELD_BUTCHER_PERCENT, its tusks whole', () => {
    const { w, hunter, quarry } = huntWorld('t1267-mammoth', 'mammoth');
    const ent = w.game.world.entities;
    w.until((v) => v.events('HuntStarted').length > 0, TICKS_PER_DAY);
    const hp = ent.get(quarry, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: quarry, attackerId: hunter, part: 'torso', damageType: 'pierce', amount: hp * 2 });
    const carried = new Set<number>();
    w.until((v) => {
      const c = ent.get(hunter, C.Worker)?.carrying ?? 0;
      if (c !== 0) carried.add(c);
      return v.events('ButcheryDone').length > 0;
    }, TICKS_PER_DAY);
    expect(w.events('HuntKill')).toHaveLength(1);
    expect(carried.size).toBe(0);
    const whole = butcherYields(220);
    const field = fieldYields(whole, FIELD_BUTCHER_PERCENT);
    expect(field).toEqual({ meat: 11, hide: 1, bone: 5, fat: 4, skull: 1, shell: 0 });
    expect(w.events('ButcheryDone')[0]).toMatchObject({ workshopId: 0, species: 'mammoth',
      yields: { ...field, parts: [{ item: 'tusk', material: 'ivory', count: 2 }] } });
    expect(ent.with(C.Corpse)).toEqual([]);
    expect(w.readers.of<{ count(id: string): number }>('13').count('raw_meat')).toBe(11);
  });
});

describe('T-1271 wild yaks can be marked for hunting', () => {
  it('SetHuntable yak is accepted while wild yaks are on the map, and only the wild one is quarry', () => {
    const w = new TestWorld({ seed: 't1271-yak', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const wild = w.spawnCreature('yak', w.index(25, 20, Z), 'wild');
    const tame = w.spawnTame('yak', w.index(30, 20, Z));
    expect(w.game.world.entities.has(wild, C.Wild)).toBe(true);
    w.spawnItem('crossbow', 'oak', w.index(1, 1, Z));
    expect(w.game.world.applyCommand({ type: 'SetHuntable', species: 'yak', on: true })).toMatchObject({ ok: true });
    w.step(10);
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.byKey(`hunt:${wild}`)).toBeDefined();
    expect(jobs.byKey(`hunt:${tame}`)).toBeUndefined();
  });

  it('a species with no wild members is refused with a reason that says so, and reindeer, which live wild in herds, are accepted', () => {
    const w = new TestWorld({ seed: 't1271-cow', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnTame('cow', w.index(30, 20, Z));
    expect(w.game.world.applyCommand({ type: 'SetHuntable', species: 'cow', on: true })).toMatchObject({ ok: false, reason: 'precondition_failed' });
    expect(w.game.world.applyCommand({ type: 'SetHuntable', species: 'reindeer', on: true })).toMatchObject({ ok: true });
    expect(strings.get('ui.reject.precondition_failed.SetHuntable')).toContain('lives wild');
  });
});
