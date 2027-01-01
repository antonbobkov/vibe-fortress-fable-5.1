/**
 * T-1943, from play-test 75: the hints that say a bend stops arrows and what a war dog needs first; the line of one who
 * bleeds while foes stand by (17 § Player-facing behavior); one line for two cats, and one for a horde among the animals
 * (08 § Registrations).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, type Motion } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { HINT_WORKSHOPS } from '@ui/hints';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const ev = (fields: Record<string, unknown>): GameEvent => fields as unknown as GameEvent;

describe('T-1943 the hints', () => {
  const text = (id: string): string => contentRegistry().table<{ id: string; text: string }>('hints').byId(id)?.text ?? '';
  it('archers who shoot in: a bend stops arrows', () => {
    expect(text('hint_line_of_fire')).toContain('A passage with a bend behind the gate stops arrows.');
  });
  it('a war dog: the kennel, what it is built with, and where it is worked out', () => {
    expect(text('hint_thief')).toContain('Dogs are trained at a kennel, which takes a rope or a chain to build.');
    expect(HINT_WORKSHOPS['hint_thief']).toEqual(['kennel']);
  });
});

describe('T-1943 nobody goes to one who bleeds beside a party', () => {
  /** A dwarf out cold and bleeding with `foes` goblins of a party near, a friend with cloth far off. */
  function fallen(seed: string, foes: number) {
    const w = world(seed);
    w.spawnItem('cloth', 'flax_cloth', w.index(50, 40, Z), 8);
    w.spawnDwarf({ at: w.index(52, 40, Z) });
    const patient = w.spawnDwarf({ at: w.index(24, 40, Z) });
    const party = w.game.world.entities.create('party');
    const raiders = Array.from({ length: foes }, (_, k) => {
      const id = w.spawnCreature('gloam_warrior', w.index(29 + k, 38, Z), 'hostile:gloam');
      w.game.world.entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
      w.game.world.entities.add(id, C.Motion, { ...(w.game.world.entities.get(id, C.Motion) as Motion), speed: 0 });
      return id;
    });
    w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 18 });
    w.step(1);
    const body = w.game.world.entities.get(patient, C.Body)!;
    body.blood = Math.floor(body.maxBlood * 0.5);
    for (const part of body.parts) part.hp = part.maxHp;
    body.conscious = false;
    w.step(1);
    return { w, patient, raiders, name: w.readers.entities.get(patient, C.Creature)!.name, log: new AnnouncementLog(strings, w.game.registry), told: [] as string[] };
  }

  it('is said once, with the foes counted', () => {
    const f = fallen('t1943-care', 4);
    const done = f.log.careKeptAlert(f.w.readers, f.told, f.w.tick);
    expect(done?.line.text).toBe(`${f.name} is bleeding, and 4 foes stand near. Nobody goes there until they are gone or killed.`);
    expect(done?.severity).toBe('danger');
    expect(f.log.careKeptAlert(f.w.readers, f.told, f.w.tick + 50)).toBeNull();
    expect(f.told).toEqual([`care_kept:${f.patient}`]);
  });

  it('not with one foe there, whom a dwarf goes past', () => {
    const f = fallen('t1943-one', 1);
    expect(f.log.careKeptAlert(f.w.readers, f.told, f.w.tick)).toBeNull();
    expect(f.told).toEqual([]);
  });
});

function announcer(w: TestWorld): AnnouncementLog {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log;
}

describe('T-1943 the animals', () => {
  it('two cats that take to one dwarf within the hour are one line; another dwarf, or another day, is another', () => {
    const w = world('t1943-cats');
    const log = announcer(w);
    const [a, b] = [w.spawnDwarf({ at: w.index(20, 20, Z) }), w.spawnDwarf({ at: w.index(22, 20, Z) })];
    const cat = (x: number): EntityId => w.spawnCreature('cat', w.index(x, 24, Z), 'fortress');
    const adopt = (dwarfId: EntityId, x: number, tick: number): void => { log.announce(ev({ type: 'PetAdopted', animalId: cat(x), dwarfId }), w.readers, tick); };
    const name = w.readers.entities.get(a, C.Creature)!.name;
    adopt(a, 20, 100);
    adopt(a, 21, 100);
    expect(log.lines.map((l) => l.text)).toEqual([`2 cats have adopted ${name}.`]);
    adopt(a, 22, 110);
    expect(log.lines.map((l) => l.text)).toEqual([`3 cats have adopted ${name}.`]);
    adopt(b, 23, 110);
    adopt(a, 24, 100 + TICKS_PER_DAY);
    expect(log.lines).toHaveLength(3);
  });

  it('a horde among them: three lines, then one that counts; a lone kill days later has its own', () => {
    const w = world('t1943-horde');
    const log = announcer(w);
    const tile = w.index(20, 20, Z);
    w.zone('pasture', [tile]);
    const goblin = w.spawnCreature('gloam_warrior', w.index(30, 20, Z), 'hostile:gloam');
    const dies = (tick: number, kind: string): void => {
      log.announce(ev({ type: 'CreatureDied', id: 900000 + tick, name: '', species: w.game.registry.table('creatures').index(kind), faction: 'fortress', tile, cause: 'killed', killerId: goblin, petOf: 0 }), w.readers, tick);
    };
    for (let k = 0; k < 12; k += 1) dies(100 + 30 * k, ['dog', 'cat', 'pig'][k % 3] as string);
    const lines = log.lines.map((l) => l.text);
    expect(lines).toHaveLength(4);
    expect(lines.slice(0, 3).every((l) => l.includes('has been killed by'))).toBe(true);
    expect(lines[3]).toBe('The animals in Pasture #1 are being killed: 12 dead so far.');
    dies(430 + 3 * TICKS_PER_DAY, 'dog');
    expect(log.lines).toHaveLength(5);
    expect(log.lines[4]!.text).toContain('has been killed by');
  });
});
