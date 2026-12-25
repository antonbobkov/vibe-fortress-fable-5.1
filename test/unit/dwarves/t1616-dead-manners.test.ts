/**
 * The dead after play-test 41 (`10` § The lingering, § Mourning): the friend in training comes to sit
 * (T-1616), a ghost left alone (T-1619) and the hall round the hearth on the Night of Names (T-1620).
 */
import { describe, expect, it } from 'vitest';
import { C, type Lingering } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { WeatherReader } from '@systems/weather';
import { lingererRows } from '@ui/panels/look-lingerer';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function flat(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 4; k += 1) w.spawnItem(k % 2 === 0 ? 'drink' : 'fine_meal', k % 2 === 0 ? 'ale' : 'dimcap', w.index(8, 10 + k, Z), 200);
  return w;
}

const component = (w: TestWorld, id: EntityId): Lingering => w.game.world.entities.get(id, C.Lingering) as Lingering;
const light = (w: TestWorld): readonly [number, number] => w.readers.of<WeatherReader>('06').daylightHours();
const rowOf = (w: TestWorld, id: EntityId, name: string): string =>
  lingererRows({ readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) }, id).find((r) => r.name === name)?.text ?? '';

/** Run to the first tick at which the clock shows `hour`, its events handled. */
function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
}

/** Orm Ashbrow dies at (30,30) and his body is lost: he stands there from the first sunset. */
function haunted(seed: string, before: (w: TestWorld, dead: EntityId) => void = () => {}, trait = 'patient'): { w: TestWorld; id: EntityId; dead: EntityId } {
  const w = flat(seed);
  const dead = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Orm Ashbrow' });
  w.game.world.entities.add(dead, C.Personality, { traits: [trait, 'stoic', 'patient'].map((t) => w.game.registry.table('personality').index(t)) as [number, number, number] });
  before(w, dead);
  w.step(2);
  const hp = w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 3 });
  w.until(() => w.events('CorpseCreated').length > 0, 60);
  w.game.world.services.items?.destroy(w.events('CorpseCreated')[0]!['id'] as EntityId, 'burned');
  toHour(w, light(w)[1]);
  w.step(2);
  return { w, id: w.readers.of<DwarvesReader>('10').lingerers()[0]!, dead };
}

describe('T-1616 the friend it waits for is a soldier', () => {
  function awaited(seed: string, mode: 'train' | 'active'): { w: TestWorld; id: EntityId; friend: EntityId } {
    let friend = 0;
    const { w, id } = haunted(seed, (world) => {
      friend = world.spawnDwarf({ at: world.index(14, 14, Z), name: 'Signe Deepfist' });
      world.zone('barracks', [14, 15, 16].flatMap((x) => [14, 15, 16].map((y) => world.index(x, y, Z))));
      expect(world.game.world.applyCommand({ type: 'CreateSquad', name: 'Cold Bolts', leaderId: friend }).ok).toBe(true);
      const squadId = world.readers.of<CombatReader>('16').squads()[0]!.id;
      expect(world.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode }).ok).toBe(true);
    });
    w.game.world.entities.add(friend, C.Creature, { ...w.game.world.entities.get(friend, C.Creature)!, sex: 1 });
    w.game.world.entities.add(id, C.Lingering, { ...component(w, id), wish: 'my_friend', wishDwarf: friend, wishName: 'Signe Deepfist' });
    return { w, id, friend };
  }

  it('one in training comes within two nights, and goes back to its training', () => {
    const { w, id, friend } = awaited('t1616-train', 'train');
    expect(w.readers.of<CombatReader>('16').onDuty(friend)).toBe(true);
    expect(rowOf(w, id, 'wish')).toBe('Signe Deepfist comes to sit a while.');
    w.until(() => w.events('SatWithTheDead').length > 0, 2 * TICKS_PER_DAY);
    w.step(2);
    expect(component(w, id)).toMatchObject({ atRest: 'wish', granted: 'Signe Deepfist' });
    w.until(() => w.game.world.entities.get(friend, C.Brain)?.behavior === 'duty', TICKS_PER_DAY);
  }, 60_000);

  it('one whose squad is active stays at its duty, and the page says so', () => {
    const { w, id } = awaited('t1616-active', 'active');
    expect(rowOf(w, id, 'wish')).toBe('Signe Deepfist comes to sit a while. She is on duty.');
    w.step(TICKS_PER_DAY);
    expect(w.events('SatWithTheDead')).toHaveLength(0);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
    w.step(1);
    expect(rowOf(w, id, 'wish')).toContain('She waits for a calm night.');
  }, 60_000);
});
