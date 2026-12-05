/**
 * T-896: on the peril-4 six-year timelines the wounded of an ambush bled out in the halls beside the
 * hospital's cloth: the bandages lay on the surface stockpile behind the gate the alert had locked,
 * `stop_bleeding` took a bandage while one was to be had, and the job stood blocked for it (out of
 * reach) until the dwarf was dead. A dressing is a bandage while one is to be had and within reach of
 * the one it is for; a waiting dressing blocked for its bandage out of reach takes a cloth within
 * reach (17 § Patients and hospitals, Bandages first), and the reverse.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;
/** A level of rock under the flat-test soil. */
const R = Z - 6;

/**
 * Two rooms in the rock joined by one tile with a door: the ward (x 10…14) with a medic, a dwarf and
 * `cloth` cloth, and the store (x 16…18) with `bandages` bandages.
 */
function ward(seed: string, cloth: number, bandages: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  w.digRoom(10, 10, R, 5, 5);
  w.digRoom(15, 12, R, 1, 1);
  w.digRoom(16, 11, R, 3, 3);
  for (let y = 8; y <= 16; y += 1) for (let x = 8; x <= 20; x += 1) w.discover(w.index(x, y, R));
  const door = w.build('door', w.index(15, 12, R));
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const medic = w.spawnDwarf({ at: w.index(13, 11, R), skills: { medicine: 20 } });
  const hurt = w.spawnDwarf({ at: w.index(11, 13, R) });
  for (const id of [medic, hurt]) {
    for (const l of labors) w.setLabor(id, l, id === medic && l === 'medicine');
    for (const need of NEEDS) w.setNeed(id, need, 0);
  }
  if (cloth > 0) w.spawnItem('cloth', 'flax_cloth', w.index(10, 10, R), cloth);
  if (bandages > 0) w.spawnItem('bandage', 'flax_cloth', w.index(18, 13, R), bandages);
  const cut = (): void => {
    world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'torso', damageType: 'edge', amount: 12 });
  };
  const bandaged = (id: EntityId): boolean => {
    const cuts = world.entities.get(id, C.Body)!.parts.flatMap((p) => p.wounds).filter((x) => x.type === 'cut');
    return cuts.length > 0 && cuts.every((x) => x.bandaged);
  };
  const lock = (): void => {
    expect(world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' }).ok).toBe(true);
  };
  const dressing = (): string | undefined => {
    const filter = w.readers.of<JobsReader>('11').byKey(`stop_bleeding:${hurt}`)?.inputs[0]?.filter;
    return filter?.category;
  };
  return { w, world, medic, hurt, cut, bandaged, lock, dressing };
}

describe('T-896 a dressing within reach', () => {
  it('a bleeding dwarf is dressed with the cloth beside it when the bandages are locked away', () => {
    const a = ward('t896-locked-away', 3, 4);
    a.lock();
    a.w.step(12);
    expect(a.w.reachable(a.w.index(11, 13, R), a.w.index(18, 13, R))).toBe(false);
    a.cut();
    a.w.step(5);
    expect(a.dressing()).toBe('textile/cloth');
    a.w.until(() => a.bandaged(a.hurt), TICKS_PER_DAY / 2);
    expect(a.bandaged(a.hurt)).toBe(true);
    expect(a.world.entities.alive(a.hurt)).toBe(true);
  });

  it("the cloth in the hospital's chest serves when the bandages are locked away", () => {
    const a = ward('t896-chest', 0, 4);
    const chestTile = a.w.index(10, 14, R);
    a.w.zone('hospital', [a.w.index(10, 13, R), chestTile]);
    const chest = a.w.build('chest', chestTile, 'oak');
    const chestItem = a.world.entities.get(chest, C.Building)!.itemId;
    const cloth = a.w.spawnItem('cloth', 'flax_cloth', chestTile, 3);
    expect(a.w.items.putIn(cloth, chestItem)).toBe(true);
    a.lock();
    a.w.step(12);
    a.cut();
    a.w.step(5);
    expect(a.dressing()).toBe('textile/cloth');
    a.w.until(() => a.bandaged(a.hurt), TICKS_PER_DAY / 2);
    expect(a.bandaged(a.hurt)).toBe(true);
  });

  it('a first aid blocked for a bandage the locks have put out of reach takes the cloth', () => {
    const a = ward('t896-blocked', 3, 4);
    a.cut();
    // The job is made for a bandage within reach, and the door is locked before the medic fetches it.
    a.w.until(() => a.dressing() !== undefined, 20);
    expect(a.dressing()).toBe('medical/bandage');
    a.lock();
    // Its fetch walk fails at the locked door; the retry finds no bandage within reach, and the job is
    // made again for the cloth.
    a.w.until(() => a.dressing() === 'textile/cloth', 300);
    expect(a.dressing()).toBe('textile/cloth');
    a.w.until(() => a.bandaged(a.hurt), TICKS_PER_DAY / 2);
    expect(a.bandaged(a.hurt)).toBe(true);
  });

  it('with the bandages within reach the bandage comes first, as before', () => {
    const a = ward('t896-open', 3, 4);
    a.cut();
    a.w.until(() => a.dressing() !== undefined, 20);
    expect(a.dressing()).toBe('medical/bandage');
    a.w.until(() => a.bandaged(a.hurt), TICKS_PER_DAY / 2);
    expect(a.bandaged(a.hurt)).toBe(true);
  });

  it('with neither within reach the bandage is still asked for, and the job waits', () => {
    const a = ward('t896-none', 0, 4);
    a.lock();
    a.w.step(12);
    a.cut();
    a.w.step(5);
    expect(a.dressing()).toBe('medical/bandage');
    a.w.step(100);
    expect(a.w.readers.of<JobsReader>('11').byKey(`stop_bleeding:${a.hurt}`)?.state).toBe('blocked');
  });
});
